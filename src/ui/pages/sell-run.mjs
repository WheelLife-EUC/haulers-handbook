// One run: how it goes, step by step, and what can go wrong. Once it is followed it stays as it is, whatever the game tells of money and place, and its step stands over the game.
import { and, answer, bars, block, buttons, capped, card, facts, fold, gauge, h, howOld, link, links, main, eyed, more, note, num, numberField, percent, plural, rough, short, steps, trip, ASK } from '../parts/index.mjs';
import { between, driven, fromTo, grounded, last, LOSS, sceneOf, stops, thinks, toRun, untick, whence, why, worlds } from './shared-sell-run.mjs';
import { newsNote, toLoop, where } from './shared-sell-loop.mjs';
import { along, alongOf } from './shared-along.mjs';
import { marker } from './shared-danger.mjs';

export const title = ({ got }) => (got.name && got.to ? `${got.name} to ${short(got.to)}` : 'One run');
export const lists = ['cargo'];

const number = (x) => (Number(x) > 0 ? Number(x) : null);
const ANY = ['sell', { tab: 'runs', side: 'any' }]; const sums = (s) => (s?.lines ?? []).reduce((n, l) => n + l.sum, 0);
export async function load(view) {
  const hand = await view.call('followed'); if (hand?.loop?.last === view.params.run && hand.id !== view.params.run) view.stay({ run: hand.id, amount: null, had: null, over: null, won: null }); // the loop has gone on to its next flight
  const p = view.params; const mine = hand?.kind === 'run' && hand.id === p.run;
  const buy = mine ? hand.steps.find((s) => s.kind === 'buy') : null; const bought = !!buy?.done; const have = mine ? hand.money?.now ?? null : number(p.money) ?? view.me.money; // the run in hand counts what was ticked as bought, too
  // A run that is only open on the page stays as it was first counted when the game says less money: most likely the player has just bought it. `had` in the address is what he had then.
  const had = !mine && view.me.live && have != null && !number(p.money) ? Math.max(number(p.had) ?? 0, have) : null; const spent = had > have; if (had && had !== number(p.had)) view.stay({ had });
  // The run in hand stays the load it was begun with, whatever the game tells of the money since: what was paid already comes on top, and what is missing now is said, not taken off.
  const line = buy?.lines[0]; const amount = mine ? number(hand.go.params.amount) ?? line?.amount ?? null : number(p.amount);
  const means = mine ? { money: Math.max((have ?? 0) + (bought ? sums(buy) : 0), line ? line.sum / line.amount * amount : 0), guided: false } : { money: spent ? had : number(p.money), ...(p.everywhere && { guided: false }) };
  const got = await view.call('run', p.run, { amount, scu: number(p.scu), bought, ...means }); const { run, to, back } = got; const paid = spent && !!run && Math.abs(had - have - run.cost) <= run.cost / 5; const id = run?.id ?? /^(.+):\d+:\d+$/.exec(p.run)?.[1];
  const steps = mine ? hand.steps : run ? (await view.call('way', { run: p.run, amounts: { [id]: run.scu } })).steps.map((s, i) => ({ ...s, n: i + 1, done: false })) : [];
  // What lies in the hold does not get less because the shelf or the room did.
  const lit = steps.find((s) => !s.done) ?? null; const lost = bought && !(run?.scu >= amount) ? amount : null; const lacks = (mine || (spent && !paid)) && run && !bought && have != null ? Math.max(0, run.cost - have) : 0;
  const at = ({ place, system }) => ({ place, system }); const trip = (a, b) => (a && b ? view.call('flight', at(a), at(b)) : null);
  const [fits, help, best, there, on, was] = await Promise.all([lacks ? view.call('run', p.run, { money: have, guided: false }) : null, mine && lit?.help ? view.call('coachAnswer', lit.help) : null, lost ? view.call('sellAll', [{ id, scu: lost }], { limit: 1 }) : null, run && !run.way?.here ? trip(got.with.from, run.from) : null, run ? trip(run.from, run.to) : null, last(view)]);
  // How much the shop usually has, out of what is saved on this PC: nobody is asked for it here, the run may have been chosen by the place of the player.
  const shelf = async () => { const from = short(run.from); await view.call('pricePast', id, { side: 'buy', shop: from, saved: true }); const { lines = [] } = (await view.call('priceDays', id, { side: 'buy', days: null, guided: false })) ?? {}; const s = lines.find((l) => l.placeId === run.from.placeId || l.short === from)?.stock; return s && s.reports > 1 ? { low: s.low, high: s.high, usual: s.usual } : null; };
  const shelved = run && !bought ? await shelf() : null;
  const loop = mine && hand.loop ? { ...hand.loop, legs: (await view.call('loop', hand.loop.key)).loop?.legs ?? null, news: await view.call('loopNews') } : null;
  const beside = await alongOf(view, 'alongRun', p.run, { amount, scu: number(p.scu), bought, ...means }); // jobs that go the same way
  return { along: beside, got, was, id, mine, loop, shelved, plan: mine && bought ? hand.plan ?? null : null, bought: bought || paid, spent, wanted: amount, steps, lit: lit?.n ?? null, help: help && { id: help.id, title: help.title }, lost: lost && { amount: lost, single: best.single }, trips: [[there, run?.from], [on, run?.to]].flatMap(([x, to]) => (x?.drive ? [{ far: x.distance, drive: x.drive, own: x.own, to: short(to) }] : [])), over: mine ? null : p.over ?? null, have, lacks, fits: fits?.most?.scu ?? 0 };
}

const LIMIT = { money: 'Your money is the limit', space: 'Your cargo space is the limit', stock: 'More is not in stock', room: 'There is no room for more', demand: 'There is no room for more' };
const PART = { route: 'fly', fly: 'fly', jump: 'fly', land: 'fly', buy: 'buy', load: 'load', sell: 'sell' };
const TICKS = { place: 'Ticks itself off when you arrive.', landed: 'Ticks itself off when you have landed.', jump: 'Ticks itself off when you are through.' };
/** Million km as one reads them: "28.9 million km", "60,000 km". */
const km = (m) => (m < 0.1 ? `${num(Number((m * 1e6).toPrecision(2)))} km` : `${num(Math.round(m * 10) / 10)} million km`);
const SAID = { buy: ['I bought it', 'bought'], sell: ['Sold', 'sold'] };
/** The steps of the way in the five one can count: fly, buy, load, fly, sell. */
const parts = (all) => all.reduce((out, s) => { const kind = PART[s.kind] ?? s.kind; const last = out.at(-1); if (last?.kind === kind && last.stop === s.stop) last.steps.push(s); else out.push({ kind, stop: s.stop, steps: [s] }); return out; }, []);

export function draw(shownTo, d) {
  const view = grounded(shownTo, d.was); const { got, mine } = d; const { run } = got; const p = view.params; const ship = got.with.ship?.name ?? null;
  if (d.over) return over(view, d);
  if (got.gone || d.lost) return gone(view, d); // before the question: nobody has to say what money they have for a run that is gone
  if (got.ask) return asks(view, d);
  if (!run) return gone(view, d);
  const narrow = view.form === 'narrow'; const wide = view.form === 'wide'; const { most, step, safe, money, back } = got; const { have } = d; const five = parts(d.steps); const { with: means } = got;

  // --- What a press does ---
  const follow = (scu) => view.follow({ kind: 'run', id: p.run, amounts: { [d.id]: scu } });
  const begin = async () => { if (!mine) await follow(run.scu); };
  const change = async (n) => { if (mine) await follow(n); view.set({ amount: n >= most.scu && !mine ? null : n }); };
  /** Ticks all that belongs to one of the five steps, or one press of the way after the other. */
  async function tick(s, on = true) {
    await begin(); const last = on && s.n === d.steps.length; const undo = untick(view, { id: p.run, steps: d.steps, step: s, last, loop: !!d.loop }); if (last && !d.loop) view.stay({ over: run.scu * run.to.price, won: run.profit });
    await view.call('stepDone', { n: s.n, on }); view.again(); if (on) view.toast(SAID[s.kind] ? `${num(run.scu)} SCU ${run.name} ${SAID[s.kind][1]} for ${num(s.kind === 'buy' ? run.cost : run.scu * run.to.price)}.` : `Done: ${s.title}.`, { undo });
  }
  const stop = async () => { await view.unfollow(); view.again(); view.toast(d.loop ? 'The loop is off your Home page.' : 'This run is off your Home page.', { undo: async () => { await follow(run.scu); view.again(); } }); };
  const shown = mine && view.settings.strip; const show = async () => { if (!view.settings.strip) await view.call('setSettings', { strip: true }); await begin(); view.again(); };
  const stands = () => view.toast('Your next step stands over the game while it runs.'); // a second press of the same hand must not stop what the first one began

  // --- The steps ---
  const large = Math.max(...(run.boxes ?? []).filter((n) => n <= run.scu)); const sizes = large > 0 && (run.boxCount === 1 ? `${num(large)} SCU` : `${large * run.boxCount === run.scu ? '' : 'up to '}${num(large)} SCU each`);
  /** What to do at a step, with the counter in front where the reports name one. The way through a station is long, so there each thing to do has its own line. */
  const told = (s, names) => { const all = [SAID[s.kind] && s.lines?.[0]?.counter && `At the counter ${s.lines[0].counter}.`, ...s.how].filter(Boolean); return (all.length > 4 ? all : [all.join(' ')]).map((t) => capped(t, { names })); };
  const loading = run.loading && `~${plural(Math.max(1, Math.round(run.loading.seconds / 60)), 'min', 'min')}, for ~${num(run.loading.fee)} aUEC`; // of the end that has it
  const WHAT = {
    fly: (s) => ({ title: `Fly to ${short(s.stop ? run.to : run.from)}`, line: between(s.stop ? run.flight : run.way) }),
    buy: () => ({ title: `Buy ${num(run.scu)} SCU for ${num(run.cost)}`, lines: [gauge(run.from.stock == null ? { none: 'stock not known' } : { have: run.scu, of: run.from.stock, words: `${num(run.scu)} of ${num(run.from.stock)} in stock` })] }),
    load: () => (run.loading && !run.byHand.includes('from') ? { title: 'The station loads it', line: loading } : { title: `Load ${plural(run.boxCount, 'box', 'boxes')} by hand`, line: [sizes, 'time not known'].filter(Boolean).join(', '), unsure: true }),
    sell: () => ({ title: `Unload and sell for ${num(run.scu * run.to.price)}`, lines: [gauge(run.to.demand == null ? { none: 'room not known' } : { have: run.scu, of: run.to.demand, words: `room for ${num(run.to.demand)}` })], line: !run.loading ? null : run.byHand.includes('to') ? `${plural(run.boxCount, 'box', 'boxes')}, by hand` : run.byHand.includes('from') ? `The station unloads it, ${loading}` : null }), // by hand at both ends says so once, at the loading
  };
  const row = (x) => {
    const lit = x.steps.find((s) => s.n === d.lit); const done = x.steps.every((s) => s.done); const { lines = [], ...what } = (WHAT[x.kind] ?? (() => ({ title: x.steps[0].title })))(x); const names = x.steps.flatMap((s) => s.keys ?? []); const now = mine && lit;
    return { ...what, state: done ? 'done' : lit ? 'now' : 'next', lines: done ? [] : [...lines, now && x.steps.length > 1 && lit.title !== what.title && `${lit.title}.`, ...(now ? told(lit, names) : [])].filter(Boolean), note: now && shownTo.me.live && TICKS[lit.doneBy],
      more: !now && !done && x.steps.flatMap((s) => [x.steps.length > 1 && s.title !== what.title ? [`${s.title}. `, told(s, names)].flat() : told(s, names)]),
      tick: { words: false, on: done, onturn: (yes) => tick(yes ? x.steps.at(-1) : x.steps[0], yes) },
      button: now ? [{ words: SAID[lit.kind]?.[0] ?? 'Done', sign: 'check', key: 'done', go: () => tick(lit) }, lit.kind === 'buy' && link({ words: 'They have none', sign: 'close', go: none }), lit.plan ? link({ words: 'See the floor plan', sign: 'map', key: 'plan', go: () => view.call('openLink', lit.plan) }) : lit.photo && link({ words: 'See a photo of the kiosk', sign: 'picture', key: 'photo', go: () => view.call('openLink', lit.photo) }), d.help && link({ words: d.help.title, sign: 'question', go: ['help', { tab: 'answer', id: d.help.id }] })].filter(Boolean) : null };
  };
  const after_ = d.loop && (d.loop.legs?.[(d.loop.n + 1) % d.loop.of] ?? null); const later = d.loop ? { title: after_ ? `Then ${num(after_.scu)} SCU of ${after_.name} to ${short(after_.to)}` : 'Then the next flight of the loop', line: after_ && `+${num(after_.profit)}`, sign: 'trade', state: 'next', go: toLoop(d.loop) } : back ? { title: `Way back: ${num(back.scu)} SCU of ${back.name}`, line: `+${num(back.profit)}`, sign: 'undo', state: 'next', go: toRun(back), button: { kind: 'sign', sign: 'arrow', ear: 'Show the way back', key: 'way back', go: toRun(back) } } : { title: 'No load for the way back is known', sign: 'undo', state: 'next', line: got.onward && `From ${short(run.to)}, the best run is ${got.onward.name} to ${short(got.onward.to)}, +${num(got.onward.profit)}`, go: got.onward && toRun(got.onward) };
  const list = () => steps({ about: 'How the run goes', rows: [...five.map(row), later] });

  // --- What can go wrong ---
  const doubts = thinks(run, ship, { cost: run.cost }).filter((w) => w.kind !== 'byHand'); const loss = doubts.some((w) => w.kind === 'money'); const less = safe && run.scu > safe.scu && !d.bought && !d.lacks; // the boxes stand in the steps
  const wrong = [facts([...doubts, !loss && { sign: 'warn', tone: 'care', words: LOSS(run.cost) }, less && { sign: 'wallet', words: `${num(safe.scu)} SCU would keep ${num(safe.keeps)} safe, for ${num(safe.profit)} profit.` }].filter(Boolean)), less && buttons([{ words: `Take ${num(safe.scu)} SCU`, sign: 'check', key: 'safer', go: () => change(safe.scu) }])].filter(Boolean);
  const ages = howOld(run.from.updatedAt) === howOld(run.to.updatedAt) ? eyed(run.from.updatedAt) && eyed(run.to.updatedAt) ? `You saw both prices ${howOld(run.from.updatedAt, 'ago')}` : `Both prices are ${howOld(run.from.updatedAt)}` : `Buying price ${howOld(run.from.updatedAt, 'said')}, selling price ${howOld(run.to.updatedAt, 'said')}`;
  const has = mine || d.spent ? have : money.now; const brings = run.scu * run.to.price; const fee = run.loading && !five.find((s) => s.kind === (run.byHand.includes('from') ? 'sell' : 'load'))?.steps.every((s) => s.done) ? run.loading.fee : 0; // once it is loaded the money of the game has it off already
  const after = (sum) => ['after selling', sum - fee, fee > 0 && rough(sum - fee)]; const three = has == null || d.lacks ? [has != null && ['now', has], !d.bought && ['to buy it', run.cost], !d.lacks && ['when you sell', brings]].filter(Boolean) : d.bought ? [['now', has], after(has + brings)] : [['now', has], ['after buying', has - run.cost], after(has - run.cost + brings)];
  const purse = () => [bars({ about: 'Your money', key: 'money', rows: three.map(([words, value, says], i) => ({ id: words, value, number: says || num(value), words, tone: i === three.length - 1 ? 'best' : 'plain' })) }), facts([d.lacks > 0 && { sign: 'warn', tone: 'care', words: `${num(d.lacks)} more than you have` }, { sign: 'clock', words: ages }, d.bought && { sign: 'info', words: 'The sums count with the reported prices, whatever you really paid.' }].filter(Boolean)), d.fits > 0 && buttons([{ words: `Take ${num(d.fits)} SCU`, sign: 'check', key: 'fits', go: () => change(d.fits) }])].filter(Boolean);
  const amount = () => numberField({ words: d.bought ? 'I bought' : 'I buy', unit: 'SCU', key: 'amount', ear: `How much ${run.name}`, value: run.scu, min: step, max: d.bought ? Math.max(run.scu, d.plan ?? 0, Math.floor((means.scu ?? 0) / step) * step) : most.scu, step, off: d.bought && !mine ? 'You bought it already.' : null, onvalue: (n) => n && n !== run.scu && change(n) });
  const none = async () => { await view.call('shelf', p.run, true); view.again(); view.toast(`${short(run.from)} is left out of your runs for two hours.`, { undo: async () => { await view.call('shelf', p.run, false); view.again(); } }); };
  const limit = d.plan ? `You bought about ${num(run.scu)} of ${num(d.plan)} SCU, going by what you paid. Put it right here if it was another amount.` : step > 1 && d.wanted > run.scu && run.scu < most.scu ? `Boxes of ${num(step)} SCU, so ${num(run.scu)} count` : run.scu >= most.scu && !mine && LIMIT[most.limit];
  const had = d.shelved && !d.bought && { sign: 'crate', tone: d.shelved.usual != null && d.shelved.usual < run.scu ? 'care' : undefined, words: `${short(run.from)} had ${num(d.shelved.low)} to ${num(d.shelved.high)} SCU lately${d.shelved.usual != null ? `, mostly around ${num(d.shelved.usual)}` : ''}.` };
  const past = !d.bought && { words: `Stock at ${short(run.from)} so far`, sign: 'clock', key: 'stock so far', go: ['sell', { tab: 'time', id: d.id, side: 'buy', shop: short(run.from) }] };
  const others = { words: `Other places to sell ${run.name}`, sign: 'list', go: ['sell', { tab: 'worth', id: d.id, places: 1 }] };
  const how = () => fold({ words: 'How is this worked out?', key: 'how' }, [`${num(run.scu)} SCU x (${num(run.to.price)} − ${num(run.from.price)}) = ${num(run.profit)} aUEC, ${percent(run.profit / run.cost)} on top of what you pay.`, d.bought ? 'That is what you bought.' : `${LIMIT[most.limit] ?? 'This is all that fits'}: ${num(most.scu)} SCU of the ${num(means.scu)} that your ship can carry.`, d.trips.length > 0 && `Quantum travel ${driven({ ...d.trips[0], ship })}: ${and(d.trips.filter((x) => x.far > 0).map((x) => `${km(x.far)} to ${x.to}`))}.`, 'Take-off, landing, jumps and loading come on top of the minutes.'].filter(Boolean).map((words) => note({ words, key: words.slice(0, 9) })));
  const quiet = [ // in one column it comes after the steps
    () => along(view, d.along, { full: narrow || !!had }),
    how,
    () => links([past, !mine && others, more({ look: 'link', rows: [mine && others, !mine && { words: 'Put it on my Home page', sign: 'home', go: async () => { await begin(); view.again(); view.toast('It stands on your Home page now.', { undo: async () => { await view.unfollow(); view.again(); } }); } }, { words: 'Add a timer', sign: 'clock', go: ['progress', { tab: 'timers' }] }, view.copy && { words: 'Copy the names', sign: 'copy', go: () => view.copy([run.name, short(run.from), short(run.to)].join(', ')) }, { words: `Buy ${run.name} somewhere else`, sign: 'swap', go: ['sell', { tab: 'runs', id: d.id }] }].filter(Boolean) })].filter(Boolean)),
    () => whence(view, { place: 'then you see how far it is' }), () => marker(view, [run.from, run.to]),
  ];
  const picture = () => card({ key: 'money and way', title: 'Your money', size: 's', parts: purse(), side: worlds(run) });
  return {
    scene: wide ? 'space' : sceneOf({ ...run[d.bought ? 'to' : 'from'], kind: run[d.bought ? 'to' : 'from'].there?.kind }, 'sell-run'), low: view.form === 'tall', thing: null,
    left: [
      () => answer({ at: 'column', number: num(run.profit), unit: 'aUEC profit', lines: [h('p.rest', { key: 'load' }, h('span', `${num(run.scu)} SCU of ${run.name}, ${fromTo(run, (means.from ?? view.me.place)?.system)}`)), run.loading && `Loading costs ~${num(run.loading.fee)} aUEC of it`].filter(Boolean) }),
      () => main(shown ? { words: 'Shown over the game', sign: 'over', pressed: true, go: stands } : { words: 'Show it over the game', sign: 'over', go: show }),
      () => d.loop && newsNote(view, d.loop.news), () => d.loop && note({ sign: 'trade', key: 'loop', words: `${where(d.loop)}.${d.loop.made ? ` The flights before brought ${num(d.loop.made)} by the reported prices.` : ''}`, buttons: [{ words: 'See the loop', go: toLoop(d.loop) }] }),
      () => mine && link({ words: d.loop ? 'Stop the loop' : 'Stop this way', sign: 'close', go: stop }),
      amount, () => limit && h('p.quiet', { key: 'limit' }, limit), () => had && facts([had], { key: 'had' }),
      () => got.unguided && why(view, means.system ?? run.from.system, '80% of your money'),
      ...(narrow ? [] : quiet),
    ],
    right: wide ? [picture] : null,
    third: wide ? [() => block({ title: 'What can go wrong', key: 'wrong', parts: wrong })] : null,
    cards: wide ? [() => card({ key: 'steps', title: 'How it goes', parts: [list()] })] : narrow ? [() => card({ key: 'steps', title: 'How it goes', parts: [list()] }), () => block({ title: 'Your money', parts: purse() }), () => card({ key: 'wrong', title: 'What can go wrong', parts: wrong })] : [picture, () => card({ key: 'steps', title: 'How it goes', parts: wrong, side: [list()] })],
    foot: narrow ? quiet : [],
  };
}

const known = ({ from, to, flight }) => ({ from, to, way: from.flight, flight, back: null });
/** Ship or money are not told: the way and its prices stand there already, only the amount is missing. */
function asks(view, d) {
  const { got } = d; const { ask, from, to } = got;
  return { scene: 'space', left: [() => answer({ at: 'column', words: ASK[ask].words, rest: `Then you see what ${got.name} from ${short(from)} to ${short(to)} brings you.` }), () => main({ words: ASK[ask].button, sign: ask === 'ship' ? 'ship' : 'wallet', go: (e) => view.ask(ask, e.currentTarget) }), () => links([{ words: `Other places to sell ${got.name}`, sign: 'list', go: ['sell', { tab: 'worth', id: d.id, places: 1 }] }])],
    right: [() => card({ key: 'the way', size: 'l', parts: [trip({ stops: stops(known(got), got.with.from, view.me.live) })], side: worlds(known(got)) })] };
}
/** The run fell through: what became of it, and what to do now. No profit, no numbers of yesterday. */
function gone(view, d) {
  const { got, lost } = d; const { gone: g, run, name, to } = got; const o = g?.offer ?? null; const [best] = lost?.single ? [lost.single] : [];
  const SAYS = { price: o && `${short(o)} pays ${num(o.price)} now, ${num(g.less)} less than you pay.`, found: o && `You found nothing left at ${short(o)}. Two hours from then on it counts again, or with a newer report.`, empty: o && `${short(o)} was ${eyed(o.updatedAt) ? 'sold out, you saw it' : 'reported sold out'} ${howOld(o.updatedAt, 'ago')}.`, full: o && `${short(o)} was ${eyed(o.updatedAt) ? 'full, you saw it' : 'reported full'} ${howOld(o.updatedAt, 'ago')}.`, old: o && `The last report from ${short(o)} is ${howOld(o.updatedAt)}.`, stock: o && `${short(o)} has less than one box left.`, room: o && `${short(o)} has no room for one box.`, boxes: o && `${short(o)} only takes larger boxes.`, money: 'Your money does not reach for one box.', space: 'Your ship has no room for one box.', none: 'One of its two places is no longer in the data.' };
  const why_ = SAYS[g?.why] || SAYS.none; const line = run ? to.demand != null && to.demand < lost.amount && `${short(to)} has room for ${num(to.demand)} SCU now.` : g?.why === 'price' && g.less === 0 ? `${short(o)} pays ${num(o.price)} now, as much as you pay.` : why_;
  if (lost) return { scene: 'space', left: [() => answer({ at: 'column', words: `You have ${num(lost.amount)} SCU of ${name}`, rest: best ? `Best place now: ${short(best)}, for ${num(best.pay)} aUEC` : 'Nobody is known to buy it now.', lines: [line].filter(Boolean) }), () => main(best ? { words: `Show the way to ${short(best)}`, sign: 'route', go: ['way', { stops: [{ place: best.place, system: best.system, placeId: best.placeId, sell: [{ id: d.id, count: lost.amount }] }] }] } : { words: 'What else is it good for?', sign: 'question', go: ['sell', { tab: 'worth', id: d.id }] }), () => link({ words: 'Stop this way', sign: 'close', go: async () => { await view.unfollow(); view.again(); } })] };
  return { scene: 'space', left: [() => answer({ at: 'column', words: g?.why === 'price' ? 'This run no longer pays' : 'This run is not there any more', rest: line }), () => main({ words: 'Show the best run now', sign: 'trade', go: ANY }), () => d.mine && link({ words: 'Stop this way', sign: 'close', go: async () => { await view.unfollow(); view.again(); } }), () => name && links([{ words: `Other places to ${to ? 'sell' : 'trade'} ${name}`, sign: 'list', go: ['sell', { tab: 'runs', id: d.id }] }])] };
}
/** The last step is done: what it brought, and the way back is the next run. */
function over(view, { got, over: sum }) {
  const { won } = view.params;
  const next = got.back ?? got.onward;
  return { scene: 'space', head: [() => answer({ words: 'All sold', rest: `for ${num(sum)} aUEC${won ? `, that is ${num(won)} profit` : ''}` })], left: [() => main(next ? { words: got.back ? 'Show the way back' : 'Show the next run', sign: 'route', go: toRun(next) } : { words: 'Show the best run now', sign: 'trade', go: ANY }), () => next && facts([{ sign: 'crate', words: `${num(next.scu)} SCU of ${next.name} to ${short(next.to)}, +${num(next.profit)}` }])] };
}
