// Home: what to do now, what is coming up, what pays best. The service says what comes first (src/data/first.js holds the order), and what became the answer stands here only once.
import { answer, ASK, block, button, buttons, buyAt, card, clock, countedFrom, crates, empty, facts, few, gauge, gauges, h, howOld, kept, left, lights, link, links, main, minutes, note, now, num, onlyIn, OPEN_JOB, picture, plural, range, room, rows, short, sign, small, span, start, steps, stock, table, textField, timeline, toggle, trip, way, when, withKeys } from '../parts/index.mjs';
import { backAStep } from './shared-earn.mjs';
import { where } from './shared-sell-loop.mjs';
import { worlds } from './shared-sell-run.mjs';
import { putAway } from './shared-mine-2.mjs';
import { newTimer } from './shared-progress-2.mjs';
import { adviceGo, advicePicture, walked, withKind } from './shared-guide.mjs';
import { jobAt, jobIn, length, movedNote, movedOf, patchName, pay, settle, toJob, whom } from './shared-home.mjs';
import { lastSession } from './shared-sessions.mjs';
import { cargoAsk, cargoLine, jobAsk } from './shared-hold.mjs';

export const title = 'What do I do now?';
export let every = 30; // the clocks. While the first lists come in it is quicker: the bar goes on with every one of them

const MIN = 60000; const DAY = 1440 * MIN;
const TROUBLE = new Set(['down', 'dead', 'wanted', 'low']); const BUSY = new Set(['hurry', 'follow']); const PAYS = new Set(['run', 'work', 'earn', 'ask']);
const PLAIN = (text) => String(text).toLowerCase().match(/[a-z0-9]+/g) ?? []; const FIRST_JOBS = 'first-jobs'; // the part of the path from which on a learner may see a run

export async function load(view) {
  await settle(view); const { call, settings } = view; const lost = Object.fromEntries(['cargo', 'jobs', 'ranks'].map((x) => [x, view.missing(x)]));
  const [first, home, timers, you, game, coach, ways, fixes, panel, sites, runs, jobs, [rank = null], played, aboard, paidJob] = await Promise.all([call('first'), call('home'), call('timers'), call('you'), call('game'), call('coach'), call('coachWays'), call('coachHelp', { part: 'trouble' }), call('hoverStatus'), call('sources'),
    lost.cargo ? null : call('runs'), lost.jobs ? null : call('bestJobs'), lost.ranks ? [] : call('nextRanks', { limit: 1 }), call('sessions'), call('cargoAboard'), call('jobAsk')]);
  const through = coach.on && coach.asked && coach.of > 0 && !coach.step; // the whole path is walked: what the page Guide me advises then is what Home says too
  const slim = ({ id, text, until, load }) => ({ id, text, until, load }); // what is left of a time is counted while it is drawn: an answer that differs only because a minute has gone would draw the whole page anew
  const lines = first ? joined([first, ...first.more]).map(({ rest, more, ...x }) => ({ ...x, ...(x.job && { job: { ...x.job, left: null } }), ...(x.timer && { timer: slim(x.timer) }) })) : [];
  const helps = await Promise.all(lines.filter((x) => TROUBLE.has(x.kind)).map((x) => call('coachAnswer', x.help))); const [x = {}] = lines; const { place = null, trip: to = null, job = null, happened = null, crime = null } = game.now ?? {};
  const there = x.job?.todo?.place ?? placeIn(x.timer?.text); const flown = place?.at && there ? await call('flight', place.at, there) : null; const fresh = home.news && settings.newsSeen !== home.news.patch ? home.news : null; const clockOf = home.hangar?.clock; const best = runs?.best ?? null;
  const hangar = clockOf ? { ...clockOf, changesIn: null, changesAt: Math.round((now() + clockOf.changesIn) / 1000) * 1000 } : null;
  return {
    lines, lost, timers: timers.map(slim), helps: Object.fromEntries(helps.map((a) => [a.id, { steps: a.steps.slice(0, 2), avoid: a.avoid }])), here: place?.at ?? null, way: flown && { minutes: flown.minutes, jumps: flown.jumps, here: flown.seconds === 0 }, to, ends: job?.endsAt ?? null, crime: crime ?? you.crime ?? 0, state: game.state,
    run: best, hold: runs?.with ?? null, job: jobs?.rows[0] ?? null, only: { run: runs?.unguided && best ? runs.with.system ?? best.from.system : null, job: jobs?.beyond ? jobs.guided : null }, can: you.open?.can ?? 0, rank, goals: home.goals, moved: await movedOf(view, you.ranks.moved), patch: home.versions.update?.patch ?? home.versions.game,
    news: fresh && { patch: fresh.patch, jobs: fresh.jobs, open: lost.jobs || !you.ranks.known ? 0 : (await call('missions', { show: 'new', mine: 'can', limit: 1 })).total },
    untold: !you.ranks.known && !timers.length && !home.goals.length, knows: coach.done > 0 || (coach.on && coach.asked), advice: through ? { said: `${walked(coach)} done.`, list: await withKind(view, coach.advice), goal: coach.nextMilestone } : null, learning: coach.on && coach.asked && !through ? coach.stages.findIndex((s) => s.state === 'now') - coach.stages.findIndex((s) => s.id === FIRST_JOBS) : null, earn: ways.rows.find((w) => w.id === ways.answer) ?? null, fixes: fixes.total,
    aboard, paidJob, played: played.last, prices: home.ages.cargo, hangar, notes: home.notes, pins: home.pins, read: (panel?.seen ?? []).slice(0, 5), parts: partsOf(settings.home), got: lost.cargo || lost.jobs ? counted(sites) : null, down: sites.some((s) => s.savedAt != null && (s.offline || (s.error && ['uex', 'wiki'].includes(s.host)))), // the window has a line of its own for that
    soon: Math.min(...[...timers.map((t) => t.until), job?.endsAt - 10 * MIN, job?.endsAt, played.soon, happened?.at + (happened?.what === 'down' ? 10 : 60) * MIN, hangar?.changesAt, [lost.cargo, lost.jobs].includes('coming') && now() + 1000].filter((t) => t > now()), 8.64e15), // the next moment at which something else can come first
  };
}
/** Food and water that are both low are one trouble with one help. */
const joined = (lines) => lines.reduce((all, x) => { const same = x.kind === 'low' && all.find((o) => o.kind === 'low' && o.help === x.help); if (same) same.with.push(x); else all.push(x.kind === 'low' ? { ...x, with: [] } : x); return all; }, []);
const placeIn = (text) => / at (.+)$/.exec(text ?? '')?.[1] ?? null; // "Refinery order at ARC-L1"
/** How many lists are through, and which is fetched now. */
const counted = (all) => { const left = all.filter((s) => !s.done && s.savedAt == null); return { done: all.length - left.length, of: all.length, now: left.length > 0 && start(left[0].label.replace(/^(UEX|CStone|Wiki) /, '')) }; };
/** "+read -notes" as { read: true, notes: false }: what was added or taken off by hand. */
const partsOf = (text) => Object.fromEntries(String(text ?? '').split(' ').filter(Boolean).map((p) => [p.slice(1), p[0] === '+']));

export function draw(view, d) {
  if (now() >= d.soon) setTimeout(() => view.again()); every = [d.lost.cargo, d.lost.jobs].includes('coming') ? 2 : 30;
  const [x = null] = d.lines; const kind = d.advice && (!x || PAYS.has(x.kind)) ? 'advice' : x?.kind ?? 'none'; if (d.lost.cargo && d.lost.jobs && (!x || PAYS.has(x.kind))) return waiting(view, d);
  const open = kept('the rest', false); const hurts = TROUBLE.has(kind); const quiet = hurts && !open.value; const told = quiet ? null : notice(view, d, x); const line = !!told || d.down; const near = nearest(d); const own = added(view, d); const wants = view.params.part === 'notes';
  // With a notice, or for somebody on their way, the two gauges fold away in a window that is not high enough for them; the parts one has added wait then behind the last link, else two of them stand open. Under the step of the guide stands one card only from the first jobs on.
  const learns = kind === 'guide' && d.learning >= 0; const much = learns || ((line || BUSY.has(kind)) && (d.learning < 0 || (!!d.run && !!d.job))); const thin = learns || (much && view.form !== 'tall');
  const all = quiet || kind === 'ask' ? [] : usual(view, d, x, line).filter(Boolean); const stand = learns && !open.value ? all.slice(0, 1) : all; const most = much || view.form === 'narrow' ? 0 : 2; const parts = open.value ? own : own.filter((p, i) => p.byHand || i < most); const gone = (thin && near.length > 0) || stand.length < all.length || parts.length < own.length;
  const say = SAYS[kind](view, d, x ?? {}); const cards = [...(say.cards ?? []), ...stand].filter(Boolean); const full = view.form === 'tall' && !own.length && !wants && !quiet;
  return {
    scene: kind === 'ask' ? 'gate' : 'home', fill: view.form === 'tall' && !brief(view), steady: true, whole: open.value || parts.some((p) => p.byHand), cursor: wants ? 'notes' : null, head: say.head,
    left: [() => main(say.main), ...(say.under ?? []), () => tracked(d, x), hurts && (() => rest(view, open, true)), !quiet && (() => coming(view, d, x, line)), !quiet && near.length > 0 && (!thin || open.value) && (() => block({ at: full && cards.length > 1 && d.run && d.job && !brief(view) ? 'foot' : null, key: 'nearest', parts: gauges(near) }))],
    right: [...(say.beside ?? []), () => told],
    cards: [wants && (() => PARTS.notes.draw(view, d)), ...cards.map((f) => () => f(size(view, cards.length, full, line))), ...(quiet ? [] : parts)],
    foot: [!quiet && (() => foot(view, d, { add: kind !== 'ask' && (!learns || open.value), open: !hurts && (gone || open.value) ? open : null }))],
  };
}

/** With larger letters the tall window holds two cards one over the other only when each says less: what is worked out and what one risks stays, the rest stands one press further on. */
const brief = (view) => view.form === 'tall' && view.size > 1;
/** Two cards fill the tall window together, as long as nothing stands below them. A card alone stays as large as it is made. */
const size = (view, count, full, line) => (brief(view) && count > 1 ? null : view.form === 'tall' ? (full && count > 1 ? 'fill' : 'l') : line ? 'm' : 'l');

// --- The answer: one function for each kind of first(). head: over both columns, main: the one button, under: what follows it, beside: level with it in the right column ---
const SIGN = { down: 'clinic', dead: 'loot', wanted: 'wanted', low: 'help' }; const NAMES = { 'jump fuel': 'Quantum fuel' };
const percent = (x) => `${Math.round(x.share * 100)}%`;
/** The same words as on the pages of Help. */
const TITLE = { down: (x) => `You were knocked out ${howOld(x.at, 'ago')}`, dead: (x) => `You died ${howOld(x.at, 'ago')}${x.path ? ` near ${x.path.split(', ')[0]}` : ''}`, wanted: (x) => `You are wanted: CrimeStat ${x.crime}`, low: (x) => `${NAMES[x.what] ?? start(x.what)} is down to ${percent(x)}${x.with.map((o) => ` and ${(NAMES[o.what] ?? o.what).toLowerCase()} to ${percent(o)}`).join('')}` };
const PRESS = { down: 'Get back up', dead: 'Get my things back', wanted: 'Clear my name', low: 'What to do' };
const fix = (x) => ['help', { tab: 'answer', id: x.help }];
function hurt(view, d, x) {
  const { steps: todo, avoid } = d.helps[x.help]; const not = () => buttons([{ words: 'Not now', key: 'not now', go: async () => { for (const o of [x, ...(x.with ?? [])]) await view.call('first', { away: o.key }); view.again(); } }]);
  return {
    head: [() => answer({ words: TITLE[x.kind](x) }), () => steps({ rows: todo.map((words) => ({ title: words })), about: 'What to do first', warning: x.kind === 'wanted' || (x.kind === 'down' && d.crime >= 1) ? avoid : null })],
    main: { words: PRESS[x.kind], sign: SIGN[x.kind], go: fix(x) }, under: [view.form === 'narrow' && not, d.to && (() => facts([{ sign: 'route', words: `${d.to.to ? `On the way to ${d.to.to}` : 'On the way'}, ${arrives(d.to)}` }], { key: 'way' }))], beside: [view.form !== 'narrow' && not],
    cards: d.lines.filter((o) => o !== x && TROUBLE.has(o.kind)).slice(0, 2).map((o) => () => card({ key: `trouble ${o.key}`, title: TITLE[o.kind](o), line: h('p', withKeys(d.helps[o.help].steps[0])), link: { words: 'What to do', sign: SIGN[o.kind], go: fix(o), key: `fix ${o.key}` }, side: o.kind === 'low' ? [o, ...o.with].map((l) => gauge({ have: l.share, of: 1, tone: 'care', words: `${o.with.length ? `${NAMES[l.what] ?? start(l.what)}, ` : ''}${percent(l)} left`, long: TITLE.low({ ...l, with: [] }) })) : null })),
  };
}
const arrives = (to) => (to.arrives > now() ? `there in ${span(to.arrives - now())}` : 'nearly there');

const letters = (text) => String(text ?? '').split(',')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
const DONE = { Deliver: 'delivered', Collect: 'collected', Load: 'loaded', Unload: 'unloaded', Mine: 'mined' };
/** What is left of a job as one sentence: "Deliver 2 more SCU" and "of Agricium to Area 18". A step the game words in another way stays as it is, a job without one has its title. */
function toDo(job) {
  const { todo: t, step, title: name } = job; if (!t) return { words: step ?? name };
  return { words: t.left ? `${t.verb} ${num(t.left)}${t.have ? ' more' : ''} ${t.unit}` : `All ${num(t.all)} ${t.unit} ${DONE[t.verb] ?? 'done'}`, rest: `of ${t.what} ${t.how} ${t.place}`, count: `${num(t.have)} of ${num(t.all)}`, done: DONE[t.verb] ?? 'done' };
}
const tracks = (job) => ['jobs', { tab: 'job', byGame: true, ...(job.id && { id: job.id }) }];
function task(view, d, { job }) {
  const say = toDo(job); const { todo: t, endsAt, done, total } = job; const there = t && letters(t.place) === letters(d.here); const time = endsAt && [h('b', endsAt > now() ? span(endsAt - now()) : 'No time'), ' left'];
  const parts = (n, of, words, more) => crates({ have: n, of, ...more, lines: [[h('b', `${num(n)} of ${num(of)}`), ` ${words}`], time].filter(Boolean) });
  return {
    head: [() => answer({ words: say.words, rest: say.rest && [say.rest, !there && way(d.way)].filter(Boolean).join(', '), check: there && 'you are there' }), () => (t ? parts(t.have, t.all, say.done, { unit: t.unit }) : total > 1 ? parts(done, total, 'steps done', { unit: 'steps', look: 'squares' }) : time && h('p', time)),
      () => (say.words !== job.title || job.from) && h('p.quiet', [say.words !== job.title && job.title, job.from && `for ${whom(job.from)}`].filter(Boolean).join(', '))],
    main: { ...OPEN_JOB, go: tracks(job) }, beside: [() => onTheWay(d)],
  };
}
/** The tracked job where something else is the answer: one line. */
const tracked = (d, x) => { const o = d.lines.find((l) => l !== x && l.job); return o && facts([{ sign: 'crate', words: `Tracked: ${o.job.title}${o.job.endsAt > now() ? `, ${span(o.job.endsAt - now())} left` : ''}`, go: tracks(o.job) }], { key: 'tracked' }); };

/** What one follows since a press: a way to a shop, a run, a way to earn. "Fly to CRU-L1" is what one reads from afar, what to do there follows. */
function followed(view, d, { follow: f }) {
  const at = /^(Fly|Go) /.test(f.headline) ? f.headline.search(/ and (?=(?:sell|buy|rent|hand) )/) : -1; const { step: s, flight: far } = f; const jumps = far?.jumps ? ` and ${far.jumps > 1 ? `${far.jumps} jumps` : 'one jump'}` : ''; const flown = far && !far.here; const more = at < 0 ? null : f.headline.slice(at + 1);
  if (f.point) return onMap(view, f);
  return {
    head: [() => answer({ words: at < 0 ? f.headline : f.headline.slice(0, at), rest: more ?? (flown ? `${minutes(far.minutes)} of quantum travel${jumps}, plus take-off and landing` : null) }), () => crates({ have: s.n - 1, of: s.of, unit: 'steps', look: 'squares', lines: [h('b', `${f.loop ? `${where(f.loop)}, step` : 'Step'} ${s.n} of ${s.of}`), more && flown && [h('b', minutes(far.minutes)), `${jumps || ' of quantum travel'}`]].filter(Boolean) }), () => h('p', withKeys(once(s), { names: s.keys }))],
    main: { words: 'Go on', sign: 'route', go: [f.go.screen, f.go.params] },
    under: [() => buttons([{ words: 'Done', ear: `Done, ${s.title}`, sign: 'check', key: 'done', go: async () => { await view.call('stepDone', { n: s.n }); view.toast(`Done: ${s.title}.`, { undo: () => view.call('stepDone', { undo: true }) }); } }, link({ words: 'Stop this way', sign: 'close', key: 'stop', go: () => stop(view, f) })])],
  };
}
/** An activity with a map: the point to go to now, what to do there, and the way back for whoever pressed too early. */
const onMap = (view, f) => ({
  head: [() => answer({ words: f.point.at, rest: f.point.do }), () => crates({ have: f.point.n - 1, of: f.point.of, unit: 'points', look: 'squares', lines: [[h('b', `Point ${f.point.n} of ${f.point.of}`), `, step ${f.step.n} of ${f.step.of}`], f.title] })],
  main: { words: 'Show the map', sign: 'map', go: ['activities', { tab: 'map', id: f.map }] },
  under: [() => buttons([{ words: 'Done', ear: `Done, ${f.point.at}`, sign: 'check', key: 'done', go: async () => { await view.call('stepDone', { point: f.point.n }); view.toast(`Done: ${f.point.at}.`, { undo: () => view.call('stepDone', { undo: true }) }); } }, backAStep(view, f.back), link({ words: 'Stop this way', sign: 'close', key: 'stop', go: () => stop(view, f) })].filter(Boolean))],
});
/** The step in one line and the first thing to do in it. Where that says the title again in more words it stands alone, and where it says no more than the title the next one follows. */
function once({ title: name, how }) {
  const [first = null, next = null] = how; const [own, its] = [PLAIN(name), PLAIN(first)]; const again = own.every((w) => its.includes(w));
  return (first && again ? (own.length === its.length ? [first, next] : [first]) : [name, first]).filter(Boolean).join('. ').replace(/([.?!])\. /, '$1 ');
}
const stop = async (view, { kind, id, headline }) => { await view.unfollow(); view.toast(`"${headline}" is stopped.`, { button: { words: 'Go back to it', go: () => view.follow({ kind, id }) } }); };

const PART = { 'get-ready': 'doors', 'wake-up': 'city-night', 'reach-ship': 'hangar', 'fly-and-land': 'cockpit', 'first-jobs': 'outpost', 'stay-alive': 'bunker', 'earn-and-spend': 'freight', 'choose-trade': 'convoy' };
/** Guide me is on: the step it stands at, with its first two actions. */
const guide = (view, d, { step: s }) => ({
  head: [() => answer({ words: s.title, rest: s.why }), () => crates({ have: s.n - 1, of: s.of, unit: 'steps', lines: [h('b', `Step ${s.n} of ${s.of}`), ['about ', h('b', minutes(s.minutes))]] })], main: { words: 'Show me how', sign: 'helmet', go: ['guide', {}] },
  cards: [s.how.length > 0 && (() => card({ key: 'step', parts: [steps({ rows: s.how.slice(0, 2).map((words, i) => ({ title: withKeys(words, { names: s.keys }), state: i ? 'next' : 'now' })), key: 'now' })], side: picture({ name: PART[s.stage] ?? 'space', dim: true }) }))],
});
function ready(view, d, { timer: t }) {
  const place = placeIn(t.text);
  return { head: [() => answer({ words: `${t.text}: time is up`, rest: `Since ${when(t.until)}.${d.way ? ` ${place} is ${d.way.here ? 'where you are' : way(d.way)}.` : ''}` })], main: { words: 'Done, remove it', sign: 'check', key: `gone ${t.id}`, go: () => gone(view, t) }, under: [() => link({ words: 'What can I sell there?', sign: 'trade', go: HAVE })], beside: [() => onTheWay(d)] };
}

const toRun = (run) => ['sell', { tab: 'runs', run: run.key }]; const RUNS = ['sell', { tab: 'routes' }]; const CAN = ['jobs', { tab: 'can' }]; const most = (view) => (view.me.live || !view.me.place) && { words: 'Best money now', sign: 'coin', key: 'most', go: ['jobs', { tab: 'money' }] }; // the line about the place one was in last needs the room
/** Where the helper counts from while the game does not say where one is. */
const from = (view, run = null) => { const { place, live } = view.me; const words = live && place ? null : countedFrom({ place, live }) || (run && `Starts at ${run.from.place}.`); return words && note({ sign: 'pin', key: 'from', words, buttons: [{ words: place ? 'Somewhere else?' : 'Say where you are', key: 'where', go: (e) => view.ask('place', e.currentTarget) }] }); };
const HAVE = ['sell', { tab: 'have' }];
const onTheWay = ({ to }) => to && note({ sign: 'quantum', key: 'way', words: `${to.to ?? 'On the way'}, ${arrives(to)}`, buttons: to.to ? [{ words: 'What can I sell there?', key: 'sell there', go: to.at ? ['places', { tab: 'place', id: to.at, sell: 1 }] : HAVE }] : [] });
/** What it costs of what one has. */
const costs = (d, run) => { const have = d.hold?.money; return crates({ have: run.cost, of: have || run.cost, unit: 'aUEC', lines: [[h('b', `Costs ${num(run.cost)}`), have ? ` of your ${num(have)}` : ' aUEC']] }); };
const money = (view, d, { run }) => ({
  head: [() => answer({ words: `${num(run.profit)} profit with one run`, rest: `${num(run.scu)} SCU of ${run.name}${run.byHand?.length ? `, ${boxes(run)} to move by hand` : ''}` }), () => costs(d, run), () => facts([warning(run)].filter(Boolean))], main: { words: 'Show me this run', sign: 'route', go: toRun(run) }, under: [() => links([{ words: 'All runs', sign: 'list', go: RUNS }, most(view)].filter(Boolean))], beside: [() => from(view, run), () => onTheWay(d)],
  cards: [(size) => card({ key: 'the way', size, parts: [trip({ stops: [run.way && view.me.place ? { name: short(view.me.place), line: view.me.live ? 'You are here' : null, here: view.me.live } : null, { name: run.from.place, line: priced('buy', run.from, view.form !== 'narrow' && stock(run.from, run.scu)), minutes: run.way?.minutes, jumps: run.way?.jumps, go: at(run.from) }, { name: run.to.place, line: priced('sell', run.to, view.form !== 'narrow' && room(run.to, run.scu)), minutes: run.flight && run.flight.seconds / 60, jumps: run.flight?.jumps, go: at(run.to) }].filter(Boolean) })], side: worlds(run) })],
});
const at = (o) => ['places', { tab: 'place', id: o.placeId }]; const priced = (how, o, holds) => [`${how} at ${num(o.price)}`, howOld(o.updatedAt, 'said'), o.stockCode && holds].filter(Boolean).map((words, i) => (i ? words.replace(/ /g, '\u00a0') : words)).join(', '); // the age breaks as a whole, and so does what is there
const boxes = (run) => plural(run.boxCount, 'box', 'boxes');
const work = (view, d, { work: j }) => ({ head: [() => answer({ words: `${pay(j)} for ${length(j)} of work`, rest: [j.title, jobAt(j, view.me.place?.system)].filter(Boolean).join(', in ') }), () => facts(jobIn(j, view.me.place?.system).slice(1))], main: { words: 'Show me this job', sign: 'job', go: toJob(j) }, under: [() => links([{ words: `All ${plural(d.can, 'job')} open to you`, sign: 'list', go: CAN }, most(view)].filter(Boolean))], beside: [() => from(view), () => onTheWay(d)] });
const earning = (w) => (['mining', 'salvage'].includes(w.kind) ? ['mine', { tab: 'start', way: w.id }] : ['jobs', { tab: 'ways', way: w.id }]); const wayPay = ({ pays: p, minutes: m }) => (p ? `${range(p.low, p.high, p)} aUEC in about ${minutes(m)}` : `about ${minutes(m)}, pay not known`); // the pay is missing while the jobs are
const earn = (view, d, { way: w }) => ({ head: [() => answer({ words: w.name, rest: wayPay(w).replace(/^a/, 'A') }), () => facts([{ sign: 'shield', words: w.riskName }, ...w.fits.slice(0, 1).map((words) => ({ sign: 'check', tone: 'good', words })), w.once && { sign: 'once', words: 'Only once' }].filter(Boolean), { across: true })], main: { words: 'Show me how', sign: 'coin', go: earning(w) }, beside: [() => onTheWay(d)] });
/** Somebody the helper knows nothing about is asked, not guessed at. */
const asks = (view, d, { ask }) => ({
  head: [() => answer({ words: ASK[ask].words, rest: `With your ${ask === 'ship' ? 'ship and your ' : ''}money this page shows what pays best for you.` })], main: { words: ASK[ask].button, sign: ask === 'ship' ? 'ship' : 'wallet', go: (e) => view.ask(ask, e.currentTarget) },
  cards: [d.untold && !d.knows && (() => card({ title: 'New to the game?', line: 'Guide me shows you every step, from your bed to your first money.', parts: [button({ words: 'Guide me', sign: 'helmet', go: ['hello', { as: 'new' }] })], side: picture({ name: 'city-night', dim: true }) })), () => firstMoney(d), () => wrong(d)].filter(Boolean),
});
const nothing = () => ({ head: [() => answer({ words: 'Nothing is waiting for you', rest: 'Pick what you feel like doing.' })], main: { words: 'Ways to earn', sign: 'coin', go: ['jobs', { tab: 'ways' }] } });
/** The whole path is walked and nothing else is waiting: the advice of the page Guide me, in its words, and the goal that is next. */
function advised(view, d) {
  const { said, list: [best, ...more], goal } = d.advice; const over = `${said} From here on you get advice.`;
  return { head: [() => answer(best ? { over, words: best.text, rest: best.why } : { over, words: 'You know your way around now' })], main: best ? { words: 'Show me how', sign: 'coin', go: adviceGo(best) } : { words: 'See what pays', sign: 'coin', go: ['jobs', { tab: 'ways' }] },
    under: [() => view.need({ ship: 'to find runs that fit', money: true })], beside: [() => onTheWay(d)],
    cards: [goal && (() => card({ key: 'next goal', size: 's', title: 'Your next goal', says: goal.name, parts: [goal.of ? gauge({ have: goal.have, of: goal.of, words: goal.left && `${goal.left} to go` }) : goal.left && h('p', `${goal.left} to go`)].filter(Boolean), link: { words: 'My goals', sign: 'goal', go: ['progress', { tab: 'goals' }] }, side: picture({ name: 'lights' }) })), ...more.slice(0, 1).map((a) => () => card({ key: 'more advice', size: 's', title: a.text, line: a.why, go: adviceGo(a), side: picture({ name: advicePicture(a) }) }))].filter(Boolean) };
}
const SAYS = { down: hurt, dead: hurt, wanted: hurt, low: hurt, hurry: task, job: task, follow: followed, guide, timer: ready, run: money, work, earn, ask: asks, advice: advised, none: nothing };

// --- One line between the answer and the cards, one at a time ---
let servers = null; // what the status page of the game said last. Home never waits for it: the line is there as soon as the page has answered
const STATUS = 'https://status.robertsspaceindustries.com/'; const LEVELS = { down: 'is down', disrupted: 'has trouble', partial: 'has trouble', notice: 'has a notice' };
const troubled = () => { const s = servers && !servers.error && servers.ok === false && (servers.systems.find((o) => o.status !== 'operational') ?? { name: 'The game', status: 'disrupted', issues: [] }); return s ? `${s.name} ${LEVELS[s.status] ?? `is ${s.status}`}${s.issues.length ? `: ${s.issues[0].replace(/\.$/, '')}` : ''}` : null; };
const known = () => (!servers ? null : servers.error || servers.ok == null ? 'Server status not known' : servers.ok ? 'Game servers up' : troubled());
const page = (kind = 'small') => ({ words: 'Status page', key: 'status page', kind, go: (e, view) => view.call('openLink', STATUS) });
function listen(view, el) { const was = known(); view.call('serverStatus').then((s) => { servers = s; if (known() !== was && el.isConnected) view.redraw(); }, () => {}); return el; }
function notice(view, d, x) {
  const status = { ...page(), go: () => view.call('openLink', STATUS) }; const bad = troubled(); const f = x?.kind === 'follow' && x.follow.ask && x.follow;
  if (view.params.part === 'servers') return listen(view, note({ sign: bad ? 'warn' : servers?.ok ? 'check' : 'info', tone: bad ? 'care' : servers?.ok ? 'good' : null, key: 'servers', words: known() ?? 'Asking the status page of the game', buttons: [status] }));
  if (bad) return note({ sign: 'warn', tone: 'care', key: 'servers', words: bad, buttons: [status] });
  const asks = cargoAsk(view, d.aboard) ?? jobAsk(view, d.paidJob); if (asks) return asks;
  if (d.played) return lastSession(view, d.played);
  if (f) return note({ sign: 'question', tone: 'ask', key: 'still', words: f.to ? `Still on your way to ${f.to}?` : `Still at it: ${f.headline}?`, buttons: [{ words: 'Yes', key: 'yes', go: () => view.follow({ kind: f.kind, id: f.id }) }, { words: 'Forget it', key: 'forget', go: () => stop(view, f) }] });
  const carried = x?.kind === 'follow' && x.follow.kind === 'run' ? null : cargoLine(view, d.aboard); // a run says itself what becomes of its cargo
  if (BUSY.has(x?.kind)) return x.kind === 'follow' ? carried : null; // on the way, or with minutes left, news can wait
  if (d.moved.length) { const asked = movedNote(view, d); if (asked) return asked; }
  if (carried) return carried;
  if (x?.kind === 'ask' || d.down) return null; if (!d.news) return d.learning == null && !view.me.live && !view.settings.gameAsked && d.state === 'off' ? letGame(view) : null; const read = () => view.call('setSettings', { newsSeen: d.news.patch });
  return note({ sign: 'star', key: 'news', words: `New in ${patchName(d.news.patch)}: ${plural(d.news.jobs, 'job')}${d.news.open ? `, ${num(d.news.open)} open to you` : ''}`, buttons: [{ words: 'Show me', key: 'show news', go: async () => { await read(); view.go(['news', {}]); } }, { words: 'Got it', key: 'got it', go: read }] });
}
const rest = (view, open, large = false) => (large ? button : link)({ words: open.value ? 'Fold it again' : 'Show the rest of Home', sign: open.value ? 'up' : 'chevron', key: 'the rest', go: () => { open.value = !open.value; view.redraw(); } });

// --- What stands under every answer ---
const TIMERS = ['progress', { tab: 'timers' }]; const HANGAR = ['progress', { tab: 'timers', part: 'hangar' }]; const NEXT = 4;
function coming(view, d, x, line) {
  const t = now(); const over = d.hangar && { id: 'hangar', at: d.hangar.phase === 'open' ? d.hangar.closesAt : d.hangar.opensAt, words: `Executive Hangar ${d.hangar.phase === 'open' ? 'shuts' : 'opens'}`, sign: 'door', go: HANGAR };
  const all = [over, d.ends && { id: 'job', at: d.ends, words: 'Your job ends', sign: 'crate', go: ['jobs', { tab: 'job', byGame: true }] }, ...d.timers.map((a) => ({ id: a.id, at: a.until, words: a.text, sign: /claim/i.test(a.text) ? 'ship' : /refin/i.test(a.text) ? 'ore' : 'clock', ...(a.until > t ? { go: (e) => aTimer(view, e.currentTarget, a) } : { button: { words: 'Done', ear: `Done, ${a.text}`, key: `gone ${a.id}`, go: () => gone(view, a) } }) }))].filter((m) => m && m.id !== x?.timer?.id && m.at - t < DAY && (m.at > t || m.button));
  const marks = all.filter((m, i) => !all.slice(0, i).some((o) => o.words === m.words && Math.abs(o.at - m.at) < MIN)).sort((a, b) => a.at - b.at); const later = marks.filter((m) => m.at > t).slice(NEXT);
  if (!marks.length && x?.kind === 'ask') return null; // nobody who has told nothing needs an empty line
  return block({ title: 'Coming up', key: 'coming', end: link({ sign: 'plus', words: 'Add a timer', key: 'add a timer', go: (e) => newTimer(view, e.currentTarget) }), parts: timeline({ marks: marks.filter((m) => !later.includes(m)), scale: view.form === 'tall' ? 3.4 : view.form === 'narrow' || line || x?.kind === 'follow' ? 1.75 : null, empty: 'No timer is running.' }), link: later.length > 0 && { words: `${num(later.length)} more later`, sign: 'clock', go: TIMERS } });
}
const aTimer = (view, el, t) => { const box = small({ at: el, title: t.text, content: [h('p', `Ready at ${clock(t.until)}, in ${span(t.until - now())}`), button({ words: 'Remove', sign: 'bin', go: () => { box.close(); return gone(view, t); } })] }); };
const gone = async (view, t) => { const back = await putAway(view, t); view.toast('The timer was removed.', { undo: async () => { await back(); view.again(); } }); view.again(); };

/** What to know before one buys, the weightiest first: the words of the page Trade runs. That it takes nearly all the money stands beside the costs already. */
const WARNS = {
  marked: (w) => w.words,
  banned: (w) => `Illegal around ${w.lands.join(' and ')}`, pads: (w, run) => `The pads at ${short(run[w.ends[0]])} are reported too small for your ship`, unsafe: (w, run) => { const [o, p] = w.ends.map((end) => run[end]); return o.system !== 'Stanton' ? `In ${o.system} nobody protects you` : `No safe zone reported at ${p ? 'either place' : short(o)}`; }, high: (w, run) => `${short(run.to)} usually pays ~${num(Math.round(w.usual / 100) * 100)}`,
  stock: (w) => `${num(w.scu)} of ${num(w.stock)} in stock: somebody may be quicker`, age: (w) => `A report is ${w.days} days old`, byHand: (w, run) => `${boxes(run)} to move by hand`, room: (w, run) => `Room for ${num(w.room)} in ${short(run.to)}, you bring ${num(w.scu)}`, jump: () => 'Your ship has no jump module, and the tunnel needs one', unknown: (w) => `Nobody has reported how much ${w.ends[0] === 'from' ? 'is in stock' : 'room there is'}`,
};
const LIGHT = new Set(['byHand', 'room', 'unknown']); const warning = (run, heavy = false) => { const w = run.warnings.find((o) => WARNS[o.kind] && !(heavy && LIGHT.has(o.kind))); return w ? { sign: 'warn', tone: 'care', words: WARNS[w.kind](w, run) } : null; };
const world = (place) => place.split(', ').at(-1);
const late = (view, what, way) => ({ says: way === 'coming' ? `The ${what} are on their way.` : `The ${what} could not be loaded.`, line: way === 'coming' ? 'This card fills in by itself.' : null, link: way === 'coming' ? null : { words: 'Try again', sign: 'again', key: `again ${what}`, go: () => view.call('refresh') } });
function runCard(view, d, size, line) {
  const { run, lost: { cargo }, hold } = d; const none = (more) => card({ title: 'Best trade run', size: 's', side: picture({ name: 'convoy', dim: true }), ...more });
  if (cargo) return none(late(view, 'cargo prices', cargo));
  if (!run) return hold?.scu === 0 && view.me.ship ? none({ says: `Your ${view.me.ship.name} has no room for cargo, so no run fits.`, link: { words: 'Count with another ship', sign: 'ship', key: 'another ship', go: (e) => view.ask('ship', e.currentTarget) } })
    : d.earn && !hold?.money && view.me.money != null ? none({ says: 'Your money buys no cargo yet.', line: `This needs none: ${d.earn.name}.`, link: { words: 'Show me how', sign: 'coin', go: earning(d.earn) } }) : null;
  const costs = { sign: 'wallet', words: `Costs ${num(run.cost)}${hold?.money ? ` of your ${num(hold.money)}` : ' aUEC'}` }; const risk = warning(run); const back = view.form === 'wide' && run.back && { sign: 'swap', words: `+${num(run.back.profit)} on the way back` }; // there the picture is too slim to say it
  const there = run.way ? { sign: 'clock', words: run.way.here ? 'Starts right here' : start(way(run.way)) } : { sign: 'pin', words: `Starts at ${short(run.from)}` };
  return card({ title: 'Best trade run', size, go: toRun(run), number: num(run.profit), unit: 'profit', line: `${num(run.scu)} SCU of ${run.name}`, age: run.oldest, link: { sign: 'route', words: 'All runs', go: RUNS }, side: worlds(run),
    facts: (d.only.run ? [warning(run, true) ?? (line ? null : costs), { sign: 'helmet', words: onlyIn(d.only.run, '80% of your money') }] : brief(view) ? [(!line || !risk) && costs, risk] : view.form === 'wide' ? [there, risk, costs, back] : [there, costs, risk]).filter(Boolean) });
}
function jobCard(view, d, size, line) {
  const { job, lost: { jobs } } = d; const none = (more) => card({ title: 'Best job for you', size: 's', side: picture({ name: 'crates', dim: true }), ...more });
  if (jobs) return none(late(view, 'jobs', jobs));
  if (!job) return none({ says: 'No job is known to be open to you.', line: 'Tell the helper your ranks and it finds them.', link: [{ words: 'Read my ranks', sign: 'eye', go: ['progress', { tab: 'you', read: true }] }, { words: 'Type them in', sign: 'write', go: ['progress', { tab: 'you' }] }] });
  const [place, rough] = [jobIn(job, view.me.place?.system).find((o) => o.sign !== 'about'), jobIn(job, view.me.place?.system).find((o) => o.sign === 'about')]; const own = d.only.job ? { sign: 'helmet', words: onlyIn(d.only.job) } : place;
  return card({ title: 'Best job for you', size, go: toJob(job), number: pay(job), unit: `for ${length(job)}`, line: job.title, facts: [((!line && !brief(view)) || !rough || d.only.job) && own, rough].filter(Boolean), // rough pay is said wherever its number stands
     link: { sign: 'list', words: `All ${plural(d.can, 'job')} open to you`, go: CAN }, side: picture({ name: 'crates', dim: true, slim: '12% 50%' }), rise: 'crate' });
}
const firstMoney = (d) => { const w = d.earn; return w && card({ title: 'Your first money', line: [`${w.name}: ${wayPay(w)}.`, `${w.riskName}${w.need?.ship ? '' : ', no ship needed'}.`], parts: [button({ words: 'Show me how', sign: 'coin', key: 'first money', go: earning(w) })], side: picture({ name: 'freight', dim: true }) }); };
const wrong = (d) => card({ title: 'Something went wrong?', line: `${plural(d.fixes, 'fix', 'fixes')}, each in a few steps`, parts: [button({ words: 'Find the fix', sign: 'help', go: ['help', {}] })], side: picture({ name: 'relay', dim: true }) });
const letGame = (view) => note({ sign: 'plug', key: 'let game', words: 'Let the game fill this in', line: 'Your money, your place and your job come by themselves.', buttons: [{ words: 'Connect to the game', go: ['settings', { tab: 'game' }] }, { words: 'No thanks', go: () => view.call('setSettings', { gameAsked: true }) }] });
/** The cards under the answer, without what the answer says already. Somebody who learns sees no run before the part "Do your first jobs". */
function usual(view, d, x, line) {
  const is = (k) => x?.kind === k; const run = !is('run') && !(is('follow') && x.follow.kind === 'run') && ((size) => runCard(view, d, size, line)); const job = !is('work') && ((size) => jobCard(view, d, size, line));
  if (d.learning != null) return d.learning < 0 ? [() => firstMoney(d), () => wrong(d)] : [d.learning === 0 && (() => firstMoney(d)), run, d.learning > 0 && job];
  return [run, job];
}
/** The rank and the goal that are closest. */
function nearest({ rank: r, goals: [g], parts }) {
  const rank = r && `${r.runs ? `${few(r.runs, true)} more ${r.runs === 1 ? 'job makes' : 'jobs make'}` : `${num(r.need)} more points make`} you ${r.next.name} with ${whom(r.faction)}`; const goal = g && !parts.goals && `${called(g)}: ${num(g.done)} of ${plural(g.total, 'step')}`;
  return [rank && { name: rank, have: r.rep, of: r.next.min, long: `${rank}: ${num(r.rep)} of ${num(r.next.min)} points`, go: ['progress', {}], key: 'rank' }, goal && { name: goal, have: g.done, of: g.total, long: g.next?.head ? `${goal}. Next: ${g.next.head}` : goal, go: ['progress', { tab: 'goal', id: g.id }], key: 'goal' }].filter(Boolean);
}
const called = (g) => g.title.replace(/ \(.+\)$/, '');
function foot(view, d, { add, open }) {
  const says = known(); const line = says && !troubled() && view.params.part !== 'servers' && link({ words: says, sign: servers.ok ? 'check' : 'question', key: 'servers', go: () => view.call('openLink', STATUS) });
  return listen(view, buttons([d.prices != null && link({ words: `Prices ${howOld(d.prices)}`, sign: 'clock', key: 'prices', go: ['settings', { tab: 'data' }] }), line, link({ words: 'Something fun', sign: 'star', key: 'fun', go: ['activities', {}] }), add && link({ words: 'Add to Home', sign: 'plus', key: 'add', go: (e) => adds(view, d, e.currentTarget) }), open && rest(view, open)].filter(Boolean)));
}

// --- Parts one adds. Each comes by itself as soon as something is in it, and goes with "Take off Home" ---
const keep = (view, parts) => view.call('setSettings', { home: Object.entries(parts).map(([name, on]) => `${on ? '+' : '-'}${name}`).join(' ') });
const off = (view, d, name) => ({ words: 'Take off Home', sign: 'close', key: `off ${name}`, go: async () => { await keep(view, { ...d.parts, [name]: false }); view.toast(`${PARTS[name].words} ${name === 'hangar' ? 'is' : 'are'} off Home.`, { undo: () => keep(view, d.parts) }); } });
const open = ({ id, kind }) => (kind === 'mission' ? ['jobs', { tab: 'job', id: id.replace(/^mission:/, '') }] : kind === 'commodity' ? ['sell', { tab: 'worth', id }] : kind === 'ship' ? ['ships', { id }] : ['gear', { id }]);
const offer = (o, how, spot = short(o)) => `${how} ${num(o.price)} at ${spot}, ${howOld(o.updatedAt)}`; const SINCE = { shop: 'Now in shops', job: 'A job for its blueprint is known', buyer: 'Somebody buys it now' };
function prices(view, d) {
  const stops = (p) => ({ words: 'Stop watching', key: `unpin ${p.id}`, go: async () => { await view.call('pin', p.id, false); view.toast(`${p.name} is no longer watched.`, { undo: () => view.call('pin', p.id, true) }); } });
  const cell = (o, usual) => (o ? { words: num(o.price), value: o.price, line: `${short(o)}, ${howOld(o.updatedAt, 'row')}${usual ? `, usually ${num(usual)}` : ''}` } : { words: null, value: null, none: 'no reports' });
  if (d.pins.length > 3) return table({ about: 'Watched prices', key: 'watched', first: 6, heads: [{ id: 'name', words: 'Name' }, { id: 'sell', words: 'Sells for', side: 'right' }, { id: 'buy', words: 'Costs', side: 'right', sort: 'up' }, { id: 'stop', words: '', sort: false, not: 'narrow' }], rows: d.pins.map((p) => ({ id: p.id, go: open(p), cells: { name: { words: p.name, line: SINCE[p.since] ?? p.what }, sell: cell(p.sell, p.usualSell !== p.sell?.price && p.usualSell), buy: cell(p.buy), stop: { words: button({ kind: 'sign', sign: 'close', ear: `Stop watching ${p.name}`, ...stops(p), words: null }), value: null } } })) });
  return rows({ about: 'Watched prices', key: 'watched', empty: { words: 'Open any item and press "Watch the price".', main: button({ words: 'Find an item', sign: 'search', go: ['sell', { tab: 'worth' }] }) }, rows: d.pins.map((p) => ({ id: p.id, go: open(p), name: p.name, line: [SINCE[p.since], p.sell ? offer(p.sell, 'sells for') : 'No sell reports', p.sell && p.usualSell && p.usualSell !== p.sell.price && `usually ${num(p.usualSell)}`, p.buy && offer(p.buy, 'costs', buyAt(p.buy))].filter(Boolean), button: { kind: 'small', ...stops(p) } })) });
}
function hangar(view, { hangar: c }) {
  if (!c) return [h('p', 'Match its five lights once and it counts down from there.')]; const five = [...Array(c.green).fill('green'), ...Array(c.red).fill('red'), ...Array(5 - c.green - c.red).fill('dark')]; const t = now();
  const [words, more] = { open: ['Open now', `It shuts in ${left(c.closesAt - t)}, at ${clock(c.closesAt)}.`], dark: ['Shut, all lights out', `They turn red in ${left(c.changesAt - t)}, and it opens at ${clock(c.opensAt)}.`] }[c.phase] ?? [`Opens in ${left(c.opensAt - t)}, at ${clock(c.opensAt)}`, `It stays open for ${span(c.closesAt - c.opensAt)}.`];
  return [lights(five), h('p', h('b', words)), h('p.quiet', more)];
}
const tell = (view, c) => ({ words: 'Tell me when it opens', sign: 'clock', key: 'tell hangar', go: async () => { await view.call('addTimer', 'Executive Hangar opens', Math.max(1, Math.round((c.opensAt - now()) / MIN)), true); view.toast(`It rings at ${clock(c.opensAt)}.`); view.again(); } });
const PARTS = {
  notes: { words: 'Notes', has: (d) => !!d.notes, draw: (view, d) => card({ key: 'part notes', title: 'Notes', parts: [textField({ ear: 'Notes', key: 'notes', value: d.notes, rows: 4, hint: 'Anything to remember for next time', onvalue: (text) => view.call('setNotes', text) })], link: (d.notes || d.parts.notes) && off(view, d, 'notes') }) },
  prices: { words: 'Watched prices', has: (d) => d.pins.length > 0, draw: (view, d) => { const own = d.pins.find((p) => p.guided)?.guided; return card({ key: 'part prices', title: 'Watched prices', parts: [prices(view, d), own && h('p.quiet', onlyIn(own))].filter(Boolean), link: off(view, d, 'prices') }); } },
  hangar: { words: 'Executive Hangar clock', has: (d) => !!d.hangar, draw: (view, d) => card({ key: 'part hangar', title: 'Executive Hangar', parts: hangar(view, d), link: [d.hangar && d.hangar.phase !== 'open' && tell(view, d.hangar), { words: d.hangar ? 'Open the clock' : 'Set the clock', sign: 'door', go: HANGAR }, off(view, d, 'hangar')].filter(Boolean) }) },
  read: { words: 'Things read in the game', has: (d) => d.read.length > 0, draw: (view, d) => card({ key: 'part read', title: 'Read in the game', parts: [rows({ about: 'Things read in the game', key: 'read', look: 'one', empty: 'What the hover panel shows you in the game stands here too.', rows: d.read.map((s) => ({ id: s.id, go: open(s), name: s.name, number: clock(s.at) })) })], link: off(view, d, 'read') }) },
  goals: { words: 'All goals in hand', has: () => false, draw: (view, d) => card({ key: 'part goals', title: 'Goals in hand', parts: [rows({ about: 'Goals in hand', key: 'goals', empty: { words: 'Nothing started yet.', main: button({ words: 'Pick a goal', sign: 'goal', go: ['progress', { tab: 'goals' }] }) }, rows: d.goals.slice(0, 4).map((g) => ({ id: g.id, go: ['progress', { tab: 'goal', id: g.id }], name: `${called(g)}: ${num(g.done)} of ${plural(g.total, 'step')}`, line: g.next?.head, bar: g.total ? g.done / g.total : null })) })], link: [d.goals.length > 4 && { words: `All ${num(d.goals.length)} goals`, sign: 'goal', go: ['progress', { tab: 'goals' }] }, off(view, d, 'goals')].filter(Boolean) }) },
};
const shown = (d, name) => d.parts[name] ?? PARTS[name].has(d);
const added = (view, d) => Object.keys(PARTS).filter((name) => shown(d, name) && !(name === 'notes' && view.params.part === 'notes')).map((name) => Object.assign(() => PARTS[name].draw(view, d), { byHand: d.parts[name] === true })).sort((a, b) => b.byHand - a.byHand); // what somebody has put there with their own hand stands first and is never folded away
/** Shows what was just added. The page is drawn anew when the setting is written, and that takes a moment. */
const reach = (key, tries = 20) => { const el = document.querySelector(`[data-key="${key}"]`); if (el) el.scrollIntoView({ block: 'center' }); else if (tries) setTimeout(reach, 50, key, tries - 1); };
function adds(view, d, el) {
  const parts = { ...d.parts };
  const one = (name) => { const it = toggle({ words: PARTS[name].words, key: `add ${name}`, on: parts[name] ?? PARTS[name].has(d), onturn: async (on) => { parts[name] = on; await keep(view, parts); if (on) reach(`part ${name}`); const next = one(name); it.replaceWith(next); next.focus(); } }); return it; };
  small({ at: el, title: 'What else do you want here?', content: Object.keys(PARTS).map((name) => h('div', one(name))) });
}

/** Nothing has come in yet: what is on its way, and what works without it. */
function waiting(view, { lost, got }) {
  const coming = [lost.cargo, lost.jobs].includes('coming'); const free = [['Guide me', 'helmet', ['guide', {}]], ['Something went wrong?', 'help', ['help', {}]], ['Keys', 'keyboard', ['help', { tab: 'keys' }]]];
  return { scene: 'space', head: [() => empty(coming ? { words: 'Your prices, ships and jobs are on their way', line: 'The first time takes about half a minute.' } : { words: 'Prices and jobs could not be loaded', line: 'Check that this PC is online, then try again. They come from the web once and are saved here after that.' })],
    left: [coming ? () => gauge({ name: got.now || 'Nearly there', have: got.done, of: got.of, words: `${num(got.done)} of ${num(got.of)}`, key: 'getting' }) : () => main({ words: 'Try again', sign: 'again', go: () => view.call('refresh') }), () => block({ title: 'These work already', parts: rows({ about: 'What works already', look: 'one', rows: free.map(([name, mark, go]) => ({ id: name, name, sign: mark, go })) }) })] };
}
