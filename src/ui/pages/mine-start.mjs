// Which way of digging or salvaging suits this ship and this money: what it brings, what it takes, how it goes, and the others beside it on one scale. With `way` the same for one of them, and everything else the guide knows about it.
import { a, and, answer, block, buttons, buyAt, capped, card, counter, empty, facts, fold, h, howOld, kept, link, links, main, minutes, note, now as today, num, OPEN_JOB, ranges, rows, sceneFor, short, steps, texts, thing as drawing, tiles, toggle, UNKNOWN, wayTo } from '../parts/index.mjs';
import { backAStep, check, danger, once, pay, shortOf, source, toMap, wayGo } from './shared-earn.mjs';
import { doubt } from './shared-guide.mjs';
import { sourcesOf } from './shared-help.mjs';
import { telling } from './shared-mine-1.mjs';
import { claimNow, counted, stands, stepsOf } from './shared-mine-2.mjs';

const KINDS = ['mining', 'salvage']; const CLAIMS = 'salvage-claims'; const ALL = ['jobs', { tab: 'ways' }]; const START = ['mine', { tab: 'start' }]; const wayAt = (id, show) => ['mine', { tab: 'start', way: id, ...(show && { show }) }];
const jobPage = (j) => ['jobs', { tab: 'job', id: j.uuid }]; const FEW = 3; const LOOK = { 'hand-mined-gems': 'tool', 'roc-mining': 'roc', 'ship-mining-rented': 'miner', 'crew-mining': 'miner', 'rented-salvage-ship': 'scraper', 'crew-salvage': 'scraper', 'salvage-claims': 'wreck' }; const PAYS = [10000, 1000000]; // the scale is the one of "Ways to earn", where all of them stand
export const title = ({ one, way }) => (one ? way?.name ?? 'How do I do it?' : 'How do I earn with rocks and wrecks?');

export async function load(view) {
  const one = view.params.way ?? null; const all = await view.call('coachWays'); const dig = all.rows.filter((w) => KINDS.includes(w.kind)); const cost = (w) => w.need.total ?? Infinity;
  const order = dig.some((w) => w.open) ? dig : [...dig].sort((x, y) => cost(x) - cost(y)); // nobody can say what one can start as long as ship and money are not known: then what takes the least comes first
  const id = one ?? (dig.find((w) => w.open && w.fits.some((x) => /^Your /.test(x))) ?? order.find((w) => w.open) ?? order[0])?.id ?? null; // what one's own ship can do goes before what has to be rented
  const [{ map }, way, on, goals, wrecks] = await Promise.all([view.call('mapFor', { id }), id ? view.call('coachWay', id) : null, view.followed(), view.call('goals'), id === CLAIMS ? view.call('salvage') : null]);
  const claim = wrecks && claimNow(wrecks.claims, view.me.place?.system ?? way?.need.system);
  if (way) way.short ??= way.steps.map((text) => ({ big: text, small: null, how: [], keys: [], go: null, draw: null, done: false })); // a way that nobody has put in short steps yet
  if (way && on?.kind === 'earn' && on.id === id) on.steps.forEach((s, i) => { const x = way.short[i]; if (x && x.big !== s.title) way.short[i] = { ...x, big: s.title, small: s.small, how: s.how, go: s.go }; }); // it leads to the rocks that are best for them, as on the card
  return {
    map, one: !!one, way, claim: claim ? { cost: claim.cost, first: !wrecks.claims.some((c) => c.level && c.did) } : null, total: all.total, goal: goals.own.find((g) => g.from?.tab === 'money' && g.from.id === id && g.next)?.id ?? null, on: on?.kind === 'earn' && on.id === id ? { n: on.n, of: on.of, done: on.steps.filter((s) => s.done).map((s) => s.n), back: on.back } : null,
    others: order.filter((w) => w.id !== id).map((w) => ({ id: w.id, name: w.name, open: w.open, risk: w.riskName, minutes: w.minutes, pays: w.pays, total: costs(w), wreck: besides(w), short: w.need.short > 0 ? missing(w.need) : null, oldest: Math.min(w.need.oldest ?? Infinity, priced(w) ?? Infinity), missing: w.missing[0] ?? null })),
  };
}
export const find = (text, view, { way, others }) => [way, ...others].filter((w) => w?.name.toLowerCase().includes(text.trim().toLowerCase())).map((w) => ({ name: w.name, sign: 'ore', line: w.pays ? `${pay(w.pays)} aUEC` : 'pay not known', address: wayAt(w.id) }));

/** How much is missing: exactly for one thing, about for a sum that the service rounds. */
const missing = (need) => `${need.total === need.things.reduce((sum, t) => sum + t.price, 0) ? '' : '~'}${num(shortOf(need))}`; // "~" only where the text adds something to the prices of the shops
const reached = (w) => w.need.short == null || w.need.short <= 0;
/** From when the prices are that its pay is worked out from. What jobs pay has no age. */
const priced = (w) => (w.pays?.from === 'worked out from prices' ? Date.parse(w.pays.date) : null);
/** What it brings and how long it takes, in one line. */
const brings = (w, view) => (w.pays ? `${pay(w.pays)} aUEC ${w.round ?? 'for one round'}, ${minutes(w.minutes)}` : view.missing('jobs') === 'coming' ? 'Pay and prices are on their way. How it goes stands here already.' : `Pay not known, ${minutes(w.minutes)}`);
/** What the money has to pay beside the things, which is the wreck in the one way that buys it. Up to 100 it is only the sum, which the service rounds up, and without a single price nobody can tell the two apart. */
const besides = ({ id, need: { things, total } }) => { if (id !== CLAIMS || !things.length) return 0; const left = total - things.reduce((sum, t) => sum + t.price, 0); return left > 100 ? Math.floor(left / 100) * 100 : 0; };
/** What it costs to start. One thing alone has its own price, the same as on its own page. */
const costs = ({ id, need }) => (need.things.length === 1 && !besides({ id, need }) ? need.things[0].price : need.total);
/** What the money is for: the ship for a day, the tools, the wreck. As long as no price is there nobody knows what it is made of. */
function spent({ id, need }) {
  if (!need.things.length) return 'to start';
  const rent = need.things.filter((t) => t.how === 'rent'); const buy = need.things.filter((t) => t.how === 'buy');
  return `to ${and([rent.length > 0 && `rent ${and(rent.map((t) => a(t.name)))} for a day`, buy.length > 0 && (rent.length === 0 ? 'buy the tools' : buy.length === 1 ? `buy ${a(buy[0].name)}` : `buy ${num(buy.length)} tools`), besides({ id, need }) > 0 && `pay ${num(besides({ id, need }))} for a claim`].filter(Boolean))}`;
}
/** The picture behind a way: what one digs by hand lies in caves, and a ROC drives on the ground of a moon. */
const SCENE = { 'hand-mined-gems': 'cave', 'roc-mining': 'outpost' };
const behind = (w) => SCENE[w.id] ?? (sceneFor({ kind: w.kind }));
const own = (w) => { const s = w.ships.find((x) => x.mine); return w.yours?.text ?? (s ? `Fits your ${s.name}` : w.fits.find((x) => /^Your /.test(x)) ?? null); };

export function draw(view, d) {
  const { one, way: w, on, goal, others, map } = d;
  if (!w) return { scene: 'space', head: [() => empty({ at: 'page', words: one ? 'This way is no longer in the guide' : 'The guide has no way to dig yet', main: main({ words: one ? 'All ways to dig' : 'All ways to earn', go: one ? START : ALL }) })] };
  const ended = kept('ended', null); if (ended.value && !on) return over(view, w, ended);
  const { form } = view; const narrow = form === 'narrow'; const { need } = w; const known = view.me.money != null; const poor = !one && !w.open && known && !reached(w);
  const isDone = (s, i) => (on ? on.done.includes(i + 1) : s.done); const at = w.short.findIndex((s, i) => !isDone(s, i)); const next = w.short[at] ?? null; const [thing] = need.things;
  const shows = kept('shown', view.params.show ?? 'steps'); const show = (id) => () => { if (narrow) kept(`fold ${id}`, false).value = true; else shows.value = id; view.redraw(); };

  /** What the helper can do for the step that is next: the way to the counter that rents the ship, what to buy and then where, the way to a moon, a tab. */
  const forStep = () => {
    if (!next?.go) return null; const { screen, params } = next.go; const go = [screen, params]; const near = thing?.flight?.here;
    if (params.buy && thing?.how === 'buy' && shows.value !== 'gear') return { sign: 'shop', words: 'Show me what to buy', go: one ? show('gear') : wayAt(w.id, 'gear') };
    const offer = near && (w.ships.find((s) => s.id === thing.id)?.rent ?? w.gear.find((g) => g.name === thing.name)?.offer); const name = params.buy ? (near ? offer && counter(offer) : thing && short(thing)) : screen === 'way' && short({ place: params.place });
    return { sign: screen === 'way' ? 'route' : 'right', words: screen !== 'way' ? next.big : name ? wayTo({ short: name }) : 'Show the way there', go };
  };
  /** What comes before the first step, or where it happens. */
  const begin = () => {
    if (w.over) return { sign: 'coin', words: 'What pays next', go: ALL }; if (poor) return { sign: 'job', words: 'Show a job that pays it', go: ['jobs', {}] };
    if (need.what === 'money' && !reached(w)) return { sign: 'coin', words: 'Show what earns it', go: ALL }; if (need.what === 'ship') return { sign: 'ship', words: 'Which ships can do it', go: one ? show('ships') : wayAt(w.id, 'ships') };
    if (need.what === 'rank') return { sign: 'ladder', words: 'Show me that rank', go: ['progress', { tab: 'rank', id: need.rank }] }; if (need.what === 'ask' && need.rank) return { sign: 'eye', words: 'Read my ranks', go: ['progress', { tab: 'you', read: true }] };
    return forStep() ?? (w.jobs.length ? { ...OPEN_JOB, go: jobPage(w.jobs[0]) } : null);
  };
  const lead = on ? { words: "Done, what's next?", sign: 'check', key: 'done', go: () => { shows.value = 'steps'; return tick(view, w, on, ended); } } : begin() ?? { words: 'Show it over the game', sign: 'over', key: 'over the game', go: () => follow(view, w) };
  const shown = !!on && !!view.settings.strip; const overGame = lead.key !== 'over the game' && { words: shown ? 'Shown over the game' : 'Show it over the game', sign: 'over', pressed: shown, key: 'over the game', go: () => { if (shown) return stands(view); shows.value = 'steps'; return follow(view, w); } };
  const adds = kept('is added', false); if (goal) adds.value = false; // from the press until the goal is drawn a second one adds nothing
  const keep = on ? { words: 'Stop this way', sign: 'close', key: 'stop', go: () => stop(view, w) } : one && (goal ? { words: 'In your goals', sign: 'goal', key: 'goal', go: ['progress', { tab: 'goal', id: goal }] } : { words: 'Add to goals', sign: 'goal', key: 'goal', go: () => add(view, w, adds) });

  const by = on ? `Step ${num(on.n)} of ${num(on.of)}` : w.over ? 'You are past this one' : poor ? null : !w.open && !known ? `The cheapest start${need.ship ? '' : ', in any ship'}` : !w.open ? 'Not open to you yet' : one ? 'You can start now' : null;
  const aged = !poor && priced(w) ? howOld(priced(w)) : null; const old = need.oldest && howOld(need.oldest); // one line for both where they are as old as each other
  const head = () => (poor ? answer({ words: `Earn ${num(costs(w))} aUEC first`, rest: `That ${need.how === 'rent' ? 'rents' : 'buys'} what it takes to ${w.name[0].toLowerCase()}${w.name.slice(1)}. You have ${num(view.me.money)}.` })
    : answer({ by: by && (!one || on || w.over || w.open || known ? [by] : null), words: w.name, rest: brings(w, view), lines: [!on && w.line, aged && `Prices ${aged}`] }));
  const asks = w.over ? {} : { ...(!view.me.ship && { ship: 'to see what it can do' }), ...(!known && { money: 'to see what you can pay' }) };

  // --- What it takes, and how it goes ---
  const lit = on || (view.guided && w.open); const mine = own(w); 
  const ticked = !on && w.short.some((s) => s.done); // then the step says that the own ship will do
  const takes = [need.total > 0 && known && (reached(w) ? one && !on && { sign: 'check', words: 'You have the money' } : { sign: 'lock', tone: 'care', words: `${missing(need)} more than you have` }), mine && !ticked && { sign: 'ship', words: mine }, w.missing.length > 0 && need.what === 'rank' && { sign: 'ladder', words: w.missing[0] }, check(w), danger(w), once(w)].filter(Boolean).slice(0, 3);
  const how = () => { const left = new Set(['green zone', 'RMC']); return steps({ look: 'drawn', key: `steps ${w.id}`, about: 'How to do it', rows: w.short.map((s, i) => {
    const [row] = stepsOf([s]); const said = s.how.map((x) => telling(capped(x, { names: s.keys }), left)); const now = lit && i === at; const yours = s.done && !on && /^Your /.test(s.small) && s.small; const step = now && on && forStep();
    return { ...row, line: s.small && capped(s.small, { names: s.keys }), ...(yours ? { title: yours, line: s.big } : !i && /^(Rent|Buy) /.test(s.big) && { draw: 'terminal' }), more: now ? null : said, lines: now ? said : null, go: s.go && !(now && step) ? [s.go.screen, s.go.params] : null, state: isDone(s, i) ? 'done' : now ? 'now' : null, button: step ? { ...step, key: 'for the step' } : null };
  }) }); };
  const course = () => card({ key: 'steps', title: 'You need', number: need.total > 0 ? num(costs(w)) : null, unit: need.total > 0 ? 'aUEC' : null, says: need.total > 0 ? null : need.total === 0 ? 'No money' : null, line: need.total > 0 ? [spent(w), d.claim && d.claim.cost < besides(w) && `Your ${d.claim.first ? 'first' : 'next'} one costs only ${num(d.claim.cost)}.`, old !== aged && old].filter(Boolean) : null,
    parts: form === 'tall' ? [facts(takes, { across: true }), how()] : [facts(takes), form === 'wide' && h('span.drawn-side', { style: { height: '200px', 'margin-top': '32px' } }, drawing(LOOK[w.id]))], link: !one && [w.mistakes.length > 0 && { sign: 'warn', words: 'What can go wrong', count: w.mistakes.length, key: 'wrong', go: wayAt(w.id, 'wrong') }, { sign: 'right', words: 'More', key: 'more', go: wayAt(w.id) }].filter(Boolean), side: form === 'tall' ? null : [how()], size: form === 'tall' ? 'fill' : null }); // in the tall window the steps have the whole width, beside them half the card would be empty

  // --- The other ways, all on one scale ---
  const whole = kept('all ways', false); const some = whole.value ? others : view.guided && (w.open || !known) ? [] : others.slice(0, FEW - (Object.keys(asks).length > 0 || counted(view) ? 1 : 0)); const oldest = Math.min(...some.map((x) => x.oldest));
  const turn = () => { whole.value = true; view.redraw(); }; const beside = () => !one && others.length > 0 && (some.length === 0 ? link({ sign: 'chevron', words: `${num(others.length)} other ways`, key: 'more ways', go: turn }) : block({ title: 'Other ways', key: 'others', end: Number.isFinite(oldest) && h('span.quiet', `prices ${howOld(oldest)}`), parts: ranges({ key: 'others', from: PAYS[0], to: PAYS[1], scale: 'tens', rows: some.map((x) => ({
    id: x.id, name: x.name, line: minutes(x.minutes), go: wayAt(x.id), low: x.pays?.low, high: x.pays?.high, words: x.pays && pay(x.pays), none: view.missing('jobs') === 'coming' ? UNKNOWN.coming : 'pay not known',
    end: h('small.quiet', !known || !x.short ? x.total == null ? 'cost not known' : `${num(x.total)} to start${x.wreck ? `, ${num(x.wreck)} of it for a claim` : ''}` : `${x.short} short`) })) }),
  link: others.length > some.length ? { sign: 'chevron', words: `${num(others.length - some.length)} more`, key: 'more ways', go: turn } : { sign: 'right', words: `All ${num(d.total)} ways to earn`, key: 'all', go: ALL } }));

  // --- One way: what else there is to know, each with how much it holds: [id, in the list, on its card, how much, what it shows] ---
  const more = !one ? [] : [
    w.jobs.length > 0 && ['jobs', 'Jobs', 'Jobs for this', w.jobs.length + w.jobsMore, () => jobs(w)],
    w.live.length > 0 && ['live', 'Right now', 'Right now', null, () => w.live.map((x) => [h('p', x.text), x.go && link({ words: LEADS[x.go.screen] ?? 'Open it', go: [x.go.screen, x.go.params] })])],
    w.mistakes.length > 0 && ['wrong', 'What can go wrong', 'What can go wrong', w.mistakes.length, () => texts(w.mistakes, { kind: 'dots' })],
    w.checks.length > 0 && ['checks', 'Before you go', 'Before you go', w.checks.length, () => checks(view, w)],
    w.gear.length > 0 && ['gear', 'What to bring', 'What to bring', w.gear.length, () => gear(w)],
    w.ships.length > 0 && ['ships', 'Ships', 'Ships that can do it', able(view, w).length, () => ships(view, w)],
    (w.next || w.opens.length > 0) && ['next', 'Where it leads', 'Where it leads', w.opens.length + (w.next ? 1 : 0), () => [w.next && h('p', w.next), links(w.opens.map((o) => ({ words: o.name, go: wayGo(o) })))]],
    ['about', 'About this way', 'About this way', null, () => { const open = doubt(w, today()); return [h('p', w.what), h('p', source(w.pays)), h('p', `${w.riskName}: ${w.riskWhy}`), open && h('p', open), fold({ words: 'Where this is from', count: w.sources.length, key: 'sources' }, () => sourcesOf(w))]; }],
  ].filter(Boolean);
  const open = narrow ? null : more.find(([id]) => id === shows.value);
  const list = () => one && !narrow && rows({ about: 'What is shown', look: 'one', key: 'views', first: lit ? 4 : 9, more: 'More about it', open: open?.[0] ?? 'steps', rows: [['steps', 'Steps', null, w.short.length], ...more].map(([id, name, , n]) => ({ id, name, number: n && num(n), go: show(id) })) });
  return {
    scene: behind(w), sticky: one, fill: form === 'tall', about: !one && { about: 'this way', title: w.name, lines: [w.what, source(w.pays), `${w.riskName}: ${w.riskWhy}`] },
    head: [head],
    left: [
      () => main(lead),
      () => buttons([toMap(map), on && backAStep(view, on.back), overGame, narrow && keep]), () => !narrow && keep && link(keep),
      () => counted(view), () => view.need(asks),
      list, () => !narrow && beside(), () => one && !narrow && link({ sign: 'left', words: `${num(others.length)} other ways`, key: 'back', go: START }),
    ],
    [form === 'tall' ? 'cards' : 'right']: [() => (open ? card({ key: open[0], title: open[2], parts: [open[4]()].flat() }) : course())],
    foot: [() => narrow && (one ? more.map(([id, , words, n, content]) => fold({ words, count: n, key: id, look: 'head' }, content)) : beside())],
  };
}

/** After the last step: what comes next, and that the helper marked it as done where it comes only once. */
function over(view, w, ended) {
  const back = async () => { ended.value = null; await view.call('stepDone', { undo: true }); };
  return {
    scene: behind(w), head: [() => answer({ by: [w.name], words: 'That was all of it', rest: w.next })],
    left: [
      () => main({ words: 'Do it once more', go: () => { ended.value = null; return follow(view, w); }, off: w.once ? 'It comes only once.' : null }),
      () => (ended.value.marked ? note({ sign: 'check', tone: 'good', words: 'Marked as done, because it comes only once.', buttons: [{ words: 'Not yet', go: back }] }) : buttons([{ words: 'Undo', sign: 'undo', go: back }, { words: 'What pays next', go: ALL }])),
    ],
    right: [() => w.opens.length > 0 && card({ title: 'Now you can', parts: [rows({ about: 'Ways that come after it', key: 'opens', rows: w.opens.map((o) => ({ id: o.id, name: o.name, sign: o.kind === 'mining' ? 'ore' : o.kind === 'salvage' ? 'wreck' : 'job', go: wayGo(o) })) })] })],
  };
}

/** The way stands over the game from now on. What stood there before waits, and one press brings it back. */
async function follow(view, w) {
  const waits = (await view.follow({ kind: 'earn', id: w.id }))?.waits;
  if (waits) view.toast(`"${waits.title}" waits.`, { button: { words: 'Go back to it', go: () => view.follow({ kind: waits.kind, id: waits.id }) } }); else view.toast('Run the game in borderless window mode, or Windows will not draw it there.');
}
/** One step further. With the last one of a way that comes only once the service marks its jobs as done, or it would stay on top of the list. */
async function tick(view, w, on, ended) {
  if (on.done.length < on.of - 1) { await view.call('stepDone', { n: on.n }); view.toast(`Step ${num(on.n)} is done.`, { undo: () => view.call('stepDone', { n: on.n, on: false }) }); return; }
  ended.value = { marked: !!w.once && w.jobs.some((j) => j.onceOnly && !j.did) }; await view.call('stepDone', { n: on.n });
}
async function stop(view, w) {
  const then = await view.unfollow(); view.toast(`"${w.name}" is stopped.${then && then.kind !== 'path' ? ` "${then.title}" goes on.` : ''}`, { button: { words: 'Go back to it', go: () => view.follow({ kind: 'earn', id: w.id }) } });
}
async function add(view, w, adds) {
  if (adds.value) return; adds.value = true; let g; try { g = await view.call('addGoal', { title: w.name, steps: w.steps.map((text, i) => ({ text, done: (w.yours?.steps ?? []).includes(i + 1) })), from: { screen: 'coach', tab: 'money', id: w.id } }); } catch (err) { adds.value = false; throw err; }
  view.toast('Added to your goals.', { undo: () => { adds.value = false; return view.call('removeGoal', g.id); } });
}

const LEADS = { mining: 'Open this ore', search: 'See who buys it', missions: 'See these jobs', trade: 'Open Trade runs', salvage: 'Open Claims' };
const CAN = { yes: ['check', 'you can take it'], likely: ['half', 'most likely'], ask: ['question', 'not known yet'], no: ['close', 'not open to you'] };
const jobs = (w) => [
  rows({ about: 'Jobs for this', key: 'jobs of it', rows: w.jobs.map((j) => ({ id: j.uuid, name: j.title, sign: j.did ? 'check' : CAN[j.can]?.[0], line: [j.systems.join(' and '), j.did ? 'you did it' : CAN[j.can]?.[1]].filter(Boolean).join(', '), number: j.pay == null ? 'pay not known' : `${j.about ? '~' : ''}${num(j.pay)}`, go: jobPage(j) })) }),
  w.jobsMore > 0 && link({ words: `And ${num(w.jobsMore)} more`, go: ['jobs', { tab: 'all', ...(w.go?.screen === 'missions' ? w.go.params : { type: 'Salvage' }) }] }),
];
/** What to tick before one goes, and on demand why each of it counts. The ticks last as long as the page is open: the next trip needs them again. */
function checks(view, w) {
  const why = kept('why', false); const one = (c) => { const ready = kept(`ready ${c.id}`, false); return toggle({ look: 'tick', words: c.text, line: why.value ? c.why : null, on: ready.value, key: c.id, onturn: (v) => { ready.value = v; view.redraw(); } }); };
  return [tiles(w.checks.map(one), { across: 1, about: 'Before you go', key: 'checks' }), buttons([{ kind: 'small', words: why.value ? 'Only what to do' : 'Say why, too', key: 'why', go: () => { why.value = !why.value; view.redraw(); } }])];
}
const gear = (w) => rows({ about: 'What to bring', key: 'gear of it', rows: w.gear.map((g) => { const o = w.need.things.find((t) => t.name === g.name) ?? g.offer; return { id: g.name, name: g.name, line: [o && `at ${buyAt(o)}`, g.rent && `rent for ${num(g.rent.price)} a day at ${buyAt(g.rent)}, ${howOld(g.rent.updatedAt, 'row')}`].filter(Boolean), number: o ? num(o.price) : 'price not known', age: o?.updatedAt, go: g.entryId ? ['gear', { id: g.entryId }] : null }; }) });
/** A way that rents nothing takes any ship: then the player's own stands first, and the others are only the cheap ones. */
const anyShip = (w) => !w.need.ship && w.need.things.every((t) => t.how !== 'rent') && w.need.what !== 'ship';
const able = ({ me: { ship } }, w) => [...(anyShip(w) && ship?.name && !w.ships.some((x) => x.mine) ? [{ id: ship.id, name: ship.name, mine: true, rent: null, buy: null }] : []), ...w.ships].sort((x, y) => y.mine - x.mine);
const ships = (view, w) => { const { ship } = view.me; const all = able(view, w);
  return [anyShip(w) && h('p', `Any ship will do${ship?.name ? `, your ${ship.name} too` : ''}.`), rows({ about: 'Ships that can do it', key: 'ships of it', first: all.length > 5 ? 4 : all.length, rows: all.map(({ id, name, mine, rent, buy }) => { const bought = buy && `${rent ? `buy for ${num(buy.price)}` : 'buy'} at ${buyAt(buy)}${rent ? `, ${howOld(buy.updatedAt, 'row')}` : ''}`; const o = rent ?? buy;
  return { id: name, name, sign: mine ? 'check' : 'ship', line: mine ? 'yours' : o ? [rent && `rent at ${buyAt(rent)}`, bought].filter(Boolean) : 'not sold, not for rent', number: !mine && o ? num(o.price) : null, unit: !mine && rent ? 'a day' : null, age: mine ? null : o?.updatedAt, go: id ? ['ships', { id }] : null }; }) })]; };
