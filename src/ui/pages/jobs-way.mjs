// How exactly do I do it? One way to earn: its steps with the place of the first one, and at the left what can go wrong, what it takes and where it leads, each on the same card.
import { answer, block, buttons, card, counter, empty, facts, fold, h, howOld, kept, link, links, main, note, now as today, num, OPEN_JOB, rows, short, steps, texts, tiles, toggle, wayTo } from '../parts/index.mjs';
import { backAStep, check, count, danger, follow as put, ground, inLine, lacking, once, overGame, picked, sketches, source, speaks, toMap, unsaid, untold, wayGo, worth } from './shared-earn.mjs';
import { doubt, sketch } from './shared-guide.mjs';
import { sourcesOf } from './shared-help.mjs';

export const title = ({ way }) => way?.name ?? 'How do I do it?';
export async function load(view) {
  const id = view.params.way; const [{ map }, way, on, goals] = await Promise.all([view.call('mapFor', { id }), view.call('coachWay', id, picked(view.params)), view.followed(), view.call('goals')]);
  return { map, way, goal: goals.own.find((g) => g.from?.tab === 'money' && g.from.id === id && g.next)?.id ?? null, on: on?.kind === 'earn' && on.id === id ? { n: on.n, of: on.of, done: on.steps.filter((s) => s.done).map((s) => s.n), back: on.back } : null };
}

const ALL = ['jobs', { tab: 'ways' }]; const RUNS = { words: 'Open Trade runs', go: ['sell', { tab: 'runs' }] };
const plain = (name) => name.replace(/ ?\([^)]*\).*$/, '').toLowerCase(); // "Verified Bounty: (target) | Low-Risk Target": what stands in brackets changes from job to job
const jobPage = (j) => ['jobs', { tab: 'job', id: j.uuid }]; const jobList = (go) => ['jobs', { tab: 'all', ...go?.params }];
const LEADS = { missions: 'See these jobs', trade: 'Open Trade runs', mining: 'Open this ore', search: 'See who buys it', salvage: 'Open Claims' }; // what the service calls the pages
const CAN = { yes: ['check', 'you can take it'], likely: ['half', 'most likely'], ask: ['question', 'not known yet'], no: ['close', 'not open to you'] };
/** Jobs, and the versions of one, as they fit here and now: first those that are not done and open to them, of these the ones in the star system they are in, then what they can take for sure, then the best paid. */
const bestFirst = (list, here) => { const order = Object.keys(CAN); const by = (j) => [j.did || j.can === 'no', here && !j.systems.includes(here), order.indexOf(j.can), -j.pay].map(Number); return [...list].sort((x, y) => { const [p, q] = [by(x), by(y)]; const i = p.findIndex((v, k) => v !== q[k]); return i < 0 ? 0 : p[i] - q[i]; }); };

export function draw(view, { way: w, on, goal, map }) {
  if (!w) return { scene: 'space', head: [() => empty({ at: 'page', words: 'This way is no longer in the guide', main: main({ words: 'All ways', go: ALL }) })] };
  const ended = kept('ended', null); if (ended.value && !on) return over(view, w, ended);
  const form = view.form; const narrow = form === 'narrow'; const { need } = w; const own = w.yours?.steps ?? []; const names = new Set(w.jobs.map((j) => j.title)); const unsure = unsaid(w, view); const here = view.me.place?.system ?? null;
  const isDone = (n) => (on ? on.done.includes(n) : own.includes(n)); const now = w.steps.findIndex((_, i) => !isDone(i + 1)); const first = w.steps[now]?.toLowerCase() ?? '';
  const at = kept('shown', 'steps'); const show = (id) => () => { at.value = id; view.redraw(); };

  /** What has to be got: of tools and arms first what they are, then the way to the counter, or to the place where it is. */
  const fetch = (t) => {
    const g = w.gear.find((x) => x.name === t.name); if (g && at.value !== 'gear') return { sign: 'shop', words: 'Show me what to buy', go: show('gear') };
    const o = g?.offer ?? t; const door = (o.here || t.flight?.here) && counter(g ? o : w.ships.find((s) => s.id === t.id)?.[t.how] ?? t); return { sign: 'route', words: door ? `Show the way to ${door}` : wayTo({ ...o, short: short(o), here: t.flight?.here }), go: ['way', { place: o.place, system: o.system, buy: t.how === 'rent' ? { id: t.id, rent: true } : { id: t.id, count: 1 } }] };
  };
  /** What the helper can do for the step that is next: the way to what it buys, the job it names, the trade runs. */
  const forStep = () => {
    if (/^(?:rent|buy)\b/.test(first) && need.things.length) return fetch(need.things.find((t) => w.gear.some((g) => g.name === t.name && g.offer?.here)) ?? need.things[0]); // first what is sold here
    const [job] = bestFirst(w.jobs.filter((j) => first.includes(plain(j.title))), here); if (job) return { ...OPEN_JOB, go: jobPage(job) };
    return /trade runs/.test(first) ? RUNS : null;
  };
  /** What comes before the first step, or where it happens. A ship one has not comes before everything else. */
  const start = () => {
    if (w.over) return { words: 'What pays next', go: ALL };
    if (need.what === 'money') return { words: 'Show what earns it', go: ALL };
    if (need.what === 'ship' && !unsure) return { words: 'Which ships can do it', go: show('ships') };
    if (need.what === 'rank') return { words: 'Show me that rank', go: ['progress', { tab: 'rank', id: need.rank }] };
    if (need.what === 'ask' && need.rank) return { words: 'Read my ranks', go: ['progress', { tab: 'you', read: true }] };
    const ship = need.things.find((t) => w.ships.some((s) => s.id === t.id)); if (ship) return fetch(ship);
    return forStep() ?? (names.size === 1 ? { ...OPEN_JOB, go: jobPage(bestFirst(w.jobs, here)[0]) } : names.size ? { words: 'Jobs for this', go: show('jobs') } : w.go?.screen === 'trade' ? RUNS : w.go?.screen === 'missions' ? { words: 'Show these jobs', go: jobList(w.go) } : w.gear.length ? { words: 'What to bring', go: show('gear') } : null);
  };
  const lead = on ? { words: "Done, what's next?", sign: 'check', key: 'done', go: () => tick(view, w, on, ended) } : start() ?? { ...overGame(view, false, () => follow(view, w)), pressed: null };
  const shown = !!on && !!view.settings.strip; const isOver = lead.key === 'over the game';
  const adds = kept('is added', false); if (goal) adds.value = false; // from the press until the goal is drawn a second one adds nothing
  const keep = on ? { words: 'Stop this way', sign: 'close', key: 'stop', go: () => stop(view, w) } : goal ? { words: 'In your goals', sign: 'goal', key: 'goal', go: ['progress', { tab: 'goal', id: goal }] } : { words: 'Add to goals', sign: 'goal', key: 'goal', go: () => add(view, w, own, adds) };

  /** What else there is to know, each with how much it holds: [id, in the list, on its card, how much, what it shows]. */
  const more = [
    w.jobs.length + w.jobsMore > (on ? 0 : 1) && ['jobs', 'Jobs', 'Jobs for this', w.jobs.length + w.jobsMore, () => jobs(w, here)], // the only one has the main button
    w.live.length > 0 && ['live', 'Right now', 'Right now', null, () => w.live.map((x) => block({ parts: [h('p', x.text), x.go && link({ words: LEADS[x.go.screen] ?? 'Open it', go: [x.go.screen, x.go.params] })] }))],
    w.mistakes.length > 0 && ['wrong', 'What can go wrong', 'What can go wrong', w.mistakes.length, () => texts(w.mistakes, { kind: 'dots' })],
    w.checks.length > 0 && ['checks', 'Before you go', 'Before you go', w.checks.length, () => checks(view, w)],
    w.gear.length > 0 && ['gear', 'What to bring', 'What to bring', w.gear.length, () => gear(w)],
    w.ships.length > 0 && ['ships', 'Ships', 'Ships that can do it', w.ships.length, () => ships(w)],
    (w.next || w.opens.length > 0) && ['next', 'Where it leads', 'Where it leads', w.opens.length + (w.next ? 1 : 0), () => leads(w)],
    ['about', 'About this way', 'About this way', null, () => { const open = doubt(w, today()); return block({ parts: [h('p', w.what), h('p', source(w.pays)), h('p', `${w.riskName}: ${w.riskWhy}`), open && h('p', open), fold({ words: 'Where this is from', count: w.sources.length, key: 'sources' }, () => sourcesOf(w))] }); }],
  ].filter(Boolean);
  const open = more.find(([id]) => id === at.value);

  const by = on ? `Step ${num(on.n)} of ${num(on.of)}` : w.over ? 'You are past this one' : unsure ? null : need.what === 'friend' ? 'For more than one player' : !w.open ? (view.me.money == null && need.what === 'money' ? 'It takes money to start' : 'Not open to you yet') : w.ask ? 'Check one thing first' : w.best ? 'Best for you now' : 'You can start now';
  const says = [...(w.open ? speaks(w) : unsure ? [untold(view)] : lacking(w)), w.open && check(w), danger(w), once(w)].filter(Boolean);
  const asks = w.open || w.over ? {} : { ...(w.ships.length > 0 && !view.me.ship && { ship: 'to see if yours can do it' }), ...(need.what === 'money' && view.me.money == null && { money: 'to see how much is missing' }) };
  const views = [['steps', 'Steps', null, w.steps.length], ...more]; const lit = on || (view.guided && w.open); const step = on && forStep();
  // The steps are what this page is for, so all of them stand there. Only where they would be too much to read, in the one column of a small window, the last ones fold. With Guide me on every step of a way one can begin stays open.
  const sum = (list) => list.reduce((a, b) => a + b, 0); const drawn = form === 'tall' || (!narrow && w.steps.length < 7); const draws = drawn ? sketches(w) : []; const long = w.steps.map((text, i) => count(i + 1, own.includes(i + 1) && w.yours.text, text, draws[i]?.keys)); const named = views.map(([, name, , n]) => count(name, n));
  const room = (narrow ? 163 : 213) - (view.guided && 6) - count('Ways to earn', by, w.name, worth(w, view), says.map((x) => x.words), lead.words, !isOver && 'Show it over the game', 'Add to goals', map && 'Map', on && 'Back a step', on && ['Now', step?.words]) - [0, 25, 30][Object.keys(asks).length] - sum(narrow ? named : named.slice(0, 4)); // of a list the first four rows count
  let n = long.length; if (!(view.guided && w.open)) while (n > 5 && sum(long.slice(0, n)) + (n < long.length && 3) > room) n = n === long.length ? Math.max(5, n - 2) : n - 1; // one alone is never put away
  const later = n < long.length ? Math.max(2, n - now - (lit ? 1 : 0)) : undefined; // counted from the step that is next

  const how = () => card({ key: 'steps', size: form === 'tall' ? 'fill' : null, parts: [steps({ look: drawn ? 'drawn' : 'list', key: `steps ${w.id}`, about: 'How to do it', later, rows: w.steps.map((text, i) => {
    const mine = own.includes(i + 1); const here = lit && i === now;
    return { title: mine ? w.yours.text : text, line: mine ? text : null, state: isDone(i + 1) ? 'done' : here ? 'now' : null, draw: sketch(draws[i]), button: here && step ? { words: step.words, go: step.go, key: 'for the step' } : null };
  }) })] });
  const list = () => rows({ about: 'What is shown', look: 'one', key: 'views', open: open?.[0] ?? 'steps', rows: views.map(([id, name, , n]) => ({ id, name, number: n && num(n), go: show(id) })) });
  const folds = () => more.filter((x) => x !== open).map(([id, , words, n, content]) => fold({ words, count: n, key: id, look: 'head' }, content));
  return {
    scene: ground(w), sticky: true, fill: form === 'tall',
    head: [() => answer({ by: by && [by], words: w.name, rest: worth(w, view) }), () => facts(says, { across: inLine(says) })],
    left: [
      () => main(lead),
      () => buttons([toMap(map), on && backAStep(view, on.back), !isOver && overGame(view, shown, () => follow(view, w)), narrow && keep]),
      () => !narrow && link(keep),
      () => view.need(asks),
      () => !narrow && list(),
    ],
    [form === 'tall' ? 'cards' : 'right']: [() => (open ? card({ key: open[0], title: open[2], parts: [open[4]()].flat(), link: narrow && { words: 'Back to the steps', sign: 'left', key: 'steps again', go: show('steps') } }) : how())],
    foot: [() => narrow && folds()],
  };
}

/** After the last step: what comes next, and that its jobs count as done now where it comes only once. */
function over(view, w, ended) {
  const back = () => { ended.value = null; return view.call('stepDone', { undo: true }); };
  return {
    scene: ground(w),
    head: [() => answer({ by: [w.name], words: 'That was all of it', rest: w.next })],
    left: [
      () => main({ words: 'What pays next', go: ALL }),
      () => (ended.value.marked ? note({ sign: 'check', tone: 'good', words: 'Marked as done, because it comes only once.', buttons: [{ words: 'Not yet', go: back }] })
        : buttons([{ words: 'Undo', sign: 'undo', go: back }, !w.once && { words: 'Do it once more', go: () => { ended.value = null; return follow(view, w); } }])),
    ],
    right: [() => w.opens.length > 0 && card({ title: 'Now you can', parts: [rows({ about: 'Ways that come after it', key: 'opens', rows: w.opens.map((o) => ({ id: o.id, name: o.name, sign: 'coin', go: wayGo(o) })) })] })],
  };
}

const follow = (view, w) => put(view, { kind: 'earn', id: w.id });
/** It stands over the game no longer, its ticks stay. What waited for it goes on, and that is said. */
async function stop(view, w) {
  const then = await view.unfollow(); view.toast(`"${w.name}" is stopped.${then && then.kind !== 'path' ? ` "${then.title}" goes on.` : ''}`, { button: { words: 'Go back to it', go: () => view.follow({ kind: 'earn', id: w.id }) } });
}
/** One step further. With the last one of a way that comes only once the service marks its jobs as done. The number is said along, so that a second press on the same button ticks nothing. */
async function tick(view, w, on, ended) {
  const last = on.done.length >= on.of - 1; if (last) ended.value = { marked: w.once && w.jobs.some((j) => j.onceOnly && !j.did) };
  await view.call('stepDone', { n: on.n }); if (!last) view.toast(`Step ${num(on.n)} is done.`, { undo: () => view.call('stepDone', { n: on.n, on: false }) });
}
/** A goal with all its steps, and what their own ship settles is done in it from the start. Two quick presses are one goal. */
async function add(view, w, own, adds) {
  if (adds.value) return; adds.value = true;
  try { const g = await view.call('addGoal', { title: w.name, steps: w.steps.map((text, i) => ({ text, done: own.includes(i + 1) })), from: { screen: 'coach', tab: 'money', id: w.id } }); view.toast('Added to your goals.', { undo: () => { adds.value = false; return view.call('removeGoal', g.id); } }); } catch (e) { adds.value = false; throw e; }
}

const jobs = (w, here) => [
  rows({ about: 'Jobs for this', key: 'jobs of it', rows: bestFirst(w.jobs, here).map((j) => ({ id: j.uuid, name: j.title, sign: j.did ? 'check' : CAN[j.can]?.[0], line: [j.systems.join(' and '), j.did ? 'you did it' : CAN[j.can]?.[1]].filter(Boolean).join(', '), number: `${j.about ? '~' : ''}${num(j.pay)}`, go: jobPage(j) })) }),
  w.jobsMore > 0 && link({ words: `And ${num(w.jobsMore)} more`, go: jobList(w.go) }),
];
/** What to tick before one goes, and on demand why each of it counts. The ticks last as long as the page is open: the next trip needs them again. */
const FIRST = 5; // so many things to tick stand there at once
function checks(view, w) {
  const why = kept('why', false); const one = (c) => { const tick = kept(`ready ${c.id}`, false); return toggle({ look: 'tick', words: c.text, line: why.value ? c.why : null, on: tick.value, key: c.id, onturn: (v) => { tick.value = v; view.redraw(); } }); };
  const all = kept('all checks', false); const few = w.checks.length > FIRST + 1 && !all.value; // one alone is never put away
  return [tiles((few ? w.checks.slice(0, FIRST) : w.checks).map(one), { across: 1, about: 'Before you go', key: 'checks' }), buttons([few && { kind: 'small', words: `Show ${num(w.checks.length - FIRST)} more`, key: 'the rest', go: () => { all.value = true; view.redraw(); } }, { kind: 'small', words: why.value ? 'Only what to do' : 'Say why, too', key: 'why', go: () => { why.value = !why.value; view.redraw(); } }])];
}
const gear = (w) => rows({ about: 'What to bring', key: 'gear of it', rows: w.gear.map((g) => { const o = g.offer; return { id: g.name, name: g.name, sign: g.have > 0 ? 'check' : null, line: [g.have > 0 && `you have ${num(g.have)}`, o && (o.here ? ['here', counter(o)].filter(Boolean).join(', at ') : `at ${short(o)}`), g.rent && `rent for ${num(g.rent.price)} a day at ${short(g.rent)}, ${howOld(g.rent.updatedAt, 'row')}`].filter(Boolean), number: o ? num(o.price) : 'price not known', age: o?.updatedAt, go: g.entryId ? ['gear', { id: g.entryId }] : null }; }) });
const ships = (w) => rows({ about: 'Ships that can do it', key: 'ships of it', rows: [...w.ships].sort((a, b) => b.mine - a.mine).map(({ id, name, mine, rent, buy }) => { const bought = buy && `${rent ? `buy for ${num(buy.price)}` : 'buy'} at ${short(buy)}${rent ? `, ${howOld(buy.updatedAt, 'row')}` : ''}`; const o = rent ?? buy;
  return { id: name, name, sign: 'ship', line: mine ? 'yours' : o ? [rent && `rent at ${short(rent)}`, bought].filter(Boolean) : 'not sold, not for rent', number: !mine && o ? num(o.price) : null, unit: !mine && rent ? 'a day' : null, age: mine ? null : o?.updatedAt, go: id ? ['ships', { id }] : null }; }) });
const leads = (w) => block({ parts: [w.next && h('p', w.next), links(w.opens.map((o) => ({ words: o.name, go: wayGo(o) })))] });
