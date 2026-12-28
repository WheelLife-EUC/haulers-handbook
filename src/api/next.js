'use strict';
// What comes next: the first line of Home, the one thing the player follows, the best jobs, and the ranks that are near.
const { rankJobs, earnings, payOf, canTake, comesOnce, titleFor, marksOf } = require('../data/missions');
const { hourOf, fitOf } = require('../data/jobs');
const { eventOf, EVENTS } = require('../data/eligible');
const { repPlan, waysUp } = require('../data/rep');
const { HOME } = require('../data/worth');
const { first: firstOf, settle, taskOf } = require('../data/first');
const { take, give } = require('../data/sold');
const { keyOf, headlineOf, LED } = require('../data/travel');
const { wayOfJob } = require('../data/inside');
const { saidOf, drawnOf, showHow } = require('../data/showhow');
const { wayWords } = require('../data/steps');
const { routeOf, pointsOf, reached, acceptedAt } = require('../data/routes');
const { options, DAY } = require('./shape');
const { autoLoad } = require('../data/trade');

const ABOUT = 0.9; // jobs that open nearly as many others as the best one count the same
const GUIDE = 'Guide me';
const UNDOS = 20; // ticks that can be taken back
const LITTLE = 0.1; // of what the whole load costs. Less than that was fuel or a drink
const LATE = 60000; // so long after the last tick the money for a run may come
const DEAR = 1.5; // times the reported price. Whoever pays more has bought something else, too
const NEARLY = 0.1; // a price moves a little between the report and the counter
const FILLED = 300000; // nobody fills a hold in less
const LEADS = ['way', 'run']; // what is followed from place to place
const PAYS = { buy: -1, rent: -1, sell: 1 };
/** What somebody can do who has told the helper nothing yet. */
const isEasy = (m) => !!m.hard && m.hard.skill <= 3 && m.hard.risk <= 3 && m.hard.know <= 3 && m.hard.focus < 6 && !m.board && m.systems.includes(HOME);

module.exports = (ctx) => {
  const { book } = ctx;
  const nameOf = (m) => ctx.you.nameOf(m.uuid); // kept there for all jobs
  const legal = (o) => ctx.shop.legalOnly(options(o).legalOnly);

  /** The star system the player is in and the flights from there. As long as nobody told a place it is the one of home, and there are no flights. From a star system that no list has there are none either: its gates and how far the others are nobody knows. */
  function whereabouts(shipId) {
    const from = ctx.shop.from();
    const listed = !!from && [ctx.m.places, ctx.m.raw.gameMap?.places ?? []].some((all) => all.some((p) => p.system === from.system));
    return { home: from?.system ?? ctx.shop.home(), flight: listed ? (to) => ctx.shop.flight(to, { from, ...(shipId && { shipId }) }) : null };
  }
  const homeOf = (o) => { const { system } = options(o); return typeof system === 'string' && system ? system : whereabouts().home; };
  const kept = new WeakMap(); // the checks of all jobs -> what was worked out from them. Whatever changes what is known about the player makes new checks
  function keep(key, make) {
    const checks = ctx.you.looked();
    const mine = kept.get(checks) ?? kept.set(checks, new Map()).get(checks);
    if (!mine.has(key)) mine.set(key, make(checks));
    return mine.get(key);
  }
  /** The jobs that are on offer: the usual ones, and those of an event that the player said is running. */
  function onOffer(legalOnly) {
    const { missions, events } = ctx.m.catalog;
    const running = ctx.you.running();
    return [...missions, ...(running.size ? events.filter((m) => running.has(eventOf(m).name)) : [])].filter((m) => m.released && !(legalOnly && m.illegal));
  }

  // --- The best job ---
  /**
   * The jobs this player can take, the best pay an hour first, the way to the start counted in: the same rows as in the list of jobs, so Home can't name another one. The first is the answer and has its `steps`.
   * Behind it stand also those with `unknownBox`: nobody wrote down whether the ship takes their boxes. `other` need another ship, each with why, and the first `better` of them would be the answer with that one.
   * `first`: nothing is known about the player, so the easy ones only. `guided`: the only star system that was looked at, and `beyond` what would be the answer without that.
   */
  function bestJobs(o) {
    const { shipId, guided } = options(o);
    const me = ctx.coach.player();
    const ship = ctx.coach.ship(shipId) ?? ctx.you.me().ship ?? null;
    const where = whereabouts(ctx.coach.ship(shipId) && shipId);
    const { rep, did } = book.get();
    const first = !ship && !Object.keys(rep).length && !Object.keys(did).length;
    const only = (typeof guided === 'boolean' ? guided : ctx.coach.guides()) ? where.home : null;
    const checks = ctx.you.looked();
    const fit = (m) => fitOf(m, ship);
    const pool = onOffer(legal(o)).filter((m) => !first || fit(m).why || isEasy(m));
    /** All of them in order, and the one for this player. Whoever plays alone gets none that is for a group. */
    function ranked(system) {
      const { rows } = rankJobs(pool, { by: 'payHour', mine: 'can', byName: true, limit: Infinity, system, look: (m) => checks.get(m.uuid), hour: (m) => hourOf(m, where), fit, opens: (id) => ctx.you.opens(id).count, isDone: (id) => ctx.you.copiesOf(id).some((c) => c in did) });
      const list = rows.filter((r) => r.perHour).map((r) => ({ ...r, group: checks.get(r.uuid).checks.some((c) => c.kind === 'group') }));
      return { list, top: list.find((r) => !r.why && !r.unknownBox && !r.unknownKit && !(r.group && me.crew === 'alone')) ?? null };
    }
    const { list, top } = ranked(only);
    const beyond = only && ranked(null).top;
    const why = (r) => r.why ?? (r.unknownBox ? `boxes of ${r.box} SCU, your ship's largest box is not known` : r.unknownKit ? `it takes ${r.unknownKit[0].toLowerCase()}${r.unknownKit.slice(1)}, and nobody knows whether yours can` : 'for a group');
    return {
      rows: top ? [{ ...top, steps: ctx.api.mission(top.uuid)?.steps ?? null }, ...list.filter((r) => r !== top && !r.why)] : [], other: list.filter((r) => !top || r.why).map((r) => ({ ...r, why: why(r) })),
      better: top ? list.slice(0, list.indexOf(top)).filter((r) => r.why).length : 0, first, ask: ship ? null : 'ship', guided: only, beyond: beyond && !beyond.systems.includes(only) ? beyond : null,
    };
  }

  // --- What opens other jobs ---
  /** The first of those that have the same in this field. */
  const once = (list, field) => [...Map.groupBy(list, (x) => x[field]).values()].map(([x]) => x);
  /**
   * The jobs that most others name as a condition. `asks` of them can be reached, and `now` of those are open as soon as this one is done. Those that open paid work come first.
   * Of the ones that open about as many as the best, the one in the own star system goes first, then the shortest. Two that open the same jobs stand there once.
   */
  function openers(o) {
    const legalOnly = legal(o);
    const home = homeOf(o);
    return keep(`openers|${legalOnly}|${home}`, (checks) => {
      const { did } = ctx.you.me();
      const by = (a, b) => b.paid - a.paid || b.asks - a.asks || b.own - a.own || (a.minutes ?? Infinity) - (b.minutes ?? Infinity) || a.title.localeCompare(b.title);
      const list = once(onOffer(legalOnly).filter((m) => canTake(checks.get(m.uuid)) && !did.has(m.uuid) && ctx.you.opens(m.uuid).count).map((m) => {
        const { net, rough } = earnings(m);
        const { asks, now, best, paid, names } = ctx.you.askedBy(m.uuid, { legalOnly });
        return { name: nameOf(m), key: names.join('|'), uuid: m.uuid, title: titleFor(m), from: m.faction ?? m.giver ?? null, asks, now, best, paid, own: m.systems.includes(home), systems: m.systems, minutes: m.minutes ?? null, net, rough, onceOnly: comesOnce(m), illegal: !!m.illegal, can: checks.get(m.uuid).can, ...marksOf(m) };
      }).filter((x) => x.asks).sort(by), 'name');
      const enough = (list[0]?.asks ?? 0) * ABOUT;
      const [first] = list.filter((x) => x.paid === list[0].paid && x.asks >= enough).sort((a, b) => b.own - a.own || (a.minutes ?? Infinity) - (b.minutes ?? Infinity));
      return once(first ? [first, ...list] : [], 'key').map(({ name, key, ...x }) => x);
    });
  }
  /**
   * What the helper would have to know. `ladders`: for how many jobs the rank there is the only open question, the most first. `unread` jobs hang on something the player could tell, and `settles` of them on the ranks
   * they have not named: so many are answered once they say that there are no others. Nothing is written down for that.
   */
  function unknowns(o) {
    const legalOnly = legal(o);
    return keep(`unknowns|${legalOnly}`, (checks) => {
      const only = new Map();
      for (const versions of Map.groupBy(ctx.m.catalog.missions.filter((m) => !(legalOnly && m.illegal)), nameOf).values()) {
        const looks = versions.map((m) => checks.get(m.uuid));
        if (looks.some((x) => canTake(x) || x.near)) continue;
        const ranks = new Set(looks.flatMap((x) => { const [one, ...rest] = x.checks.filter((c) => c.state === 'ask' || c.state === 'no'); return !rest.length && one?.kind === 'rank' && one.state === 'ask' && one.rank ? [one.rank.id] : []; }));
        for (const id of ranks) only.set(id, (only.get(id) ?? 0) + 1);
      }
      const { ask, blind } = ctx.you.open({ legalOnly });
      const then = ctx.you.open({ legalOnly, look: ctx.you.as({ all: true }) });
      const ladder = (id) => { const { faction = null, label = null } = ctx.m.tracks.find((t) => t.id === id) ?? {}; return { id, faction, label }; };
      return { ladders: [...only].map(([id, jobs]) => ({ ...ladder(id), jobs })).sort((a, b) => b.jobs - a.jobs || a.id.localeCompare(b.id)), unread: ask, blind, settles: ask - then.ask };
    });
  }

  // --- Events ---
  /** The events the data has jobs for, those with the most first. Which of them runs no source tells: `on` is what the player said, and it counts until `until`. */
  function events() {
    const running = ctx.you.running();
    const order = [...Object.values(EVENTS)];
    return [...Map.groupBy(ctx.m.catalog.events, (m) => eventOf(m).name)].map(([name, jobs]) => ({ name, prefix: eventOf(jobs[0]).prefix, names: new Set(jobs.map(nameOf)).size, on: running.has(name), until: running.get(name) ?? null }))
      .sort((a, b) => !a.prefix - !b.prefix || b.names - a.names || order.indexOf(a.name) - order.indexOf(b.name));
  }
  function setEvent(name, on) {
    if (!events().some((e) => e.name === name)) return events();
    book.setEvent(name, on ? ctx.now() : null);
    ctx.emit('book', null);
    return events();
  }

  // --- The next rank ---
  let raising = { of: null }; // ladder -> the jobs that lift the player there, once for each copy of the data
  function liftersOf(id) {
    if (raising.of !== ctx.m) {
      raising = { of: ctx.m, jobs: new Map() };
      for (const m of ctx.m.catalog.missions) for (const key of new Set(m.reputation.map((r) => `${r.faction}|${r.scope}`))) (raising.jobs.get(key) ?? raising.jobs.set(key, []).get(key)).push(m);
    }
    return raising.jobs.get(id) ?? [];
  }
  /** What the next rank of a ladder opens: the jobs that are open only then, with the most one of them pays, and the most one of them brings in an hour. */
  function opens(id, o) {
    const legalOnly = legal(o);
    const where = whereabouts();
    const hour = (m) => hourOf(m, where);
    return keep(`opens|${id}|${legalOnly}|${JSON.stringify(ctx.shop.from())}`, (checks) => {
      const now = ctx.you.standing(id);
      const next = now == null ? null : ctx.m.tracks.find((t) => t.id === id)?.ranks.find((r) => r.min > now);
      if (!next) return { count: 0, pay: null, perHour: null, names: [] };
      const then = ctx.you.as({ rep: { ...ctx.you.me().rep, [id]: next.min } });
      const asking = Map.groupBy(ctx.m.catalog.missions.filter((m) => !(legalOnly && m.illegal) && checks.get(m.uuid).checks.some((c) => c.rank?.id === id)), nameOf);
      const isOpen = new Set(ctx.m.catalog.missions.filter((m) => canTake(checks.get(m.uuid))).map(nameOf));
      const list = [...asking].filter(([name]) => !isOpen.has(name)).flatMap(([, versions]) => {
        const open = versions.filter((m) => canTake(then(m)));
        return open.length ? [{ title: titleFor(open[0]), pay: Math.max(0, ...open.map((m) => payOf(m).pay ?? 0)), hour: Math.max(0, ...open.map((m) => hour(m).perHour ?? 0)) }] : [];
      }).sort((a, b) => b.pay - a.pay || a.title.localeCompare(b.title));
      return { count: list.length, pay: list[0]?.pay || null, perHour: Math.max(0, ...list.map((x) => x.hour)) || null, names: list.map((x) => x.title) };
    });
  }
  /**
   * The ranks that are closest, those that take the fewest jobs first. Ladders the player is known on, with a rank left to reach. One without a job for it stands last.
   * With "Guide me", or `guided`, each has its best job in the own star system, and those without one there stand behind. `guided` in a row names that system where the job, or the first place, is another one because of it.
   */
  function nextRanks(o) {
    const { limit } = options(o);
    const legalOnly = legal(o);
    const home = homeOf(o);
    const ladders = keep(`ranks|${legalOnly}|${home}`, (checks) => ctx.m.tracks.flatMap((t) => {
      const rep = ctx.you.standing(t.id);
      if (rep == null || rep < 0 || (legalOnly && t.lawful === false) || !t.ranks.some((r) => r.min > rep)) return [];
      const plan = repPlan(t, liftersOf(t.id), { rep, by: 'runs', legalOnly, look: (m) => checks.get(m.uuid) });
      return [{ id: t.id, faction: t.faction, label: t.label, rep, rank: plan.rank, next: plan.next, need: plan.need, ranks: t.ranks, ways: waysUp(plan, home) }];
    }));
    const best = (r) => r.job ?? { runs: Infinity, can: 'no', systems: [] };
    const sure = (r) => (best(r).can === 'yes' ? 0 : 1);
    const near = (r) => (best(r).systems.includes(home) ? 0 : 1);
    const ranked = (only) => ladders.map(({ ways, ...r }) => { const job = (only && ways.find((j) => j.systems.includes(only))) ?? ways[0] ?? null; return { ...r, runs: job?.runs ?? null, job }; })
      .sort((a, b) => (only && near(a) - near(b)) || best(a).runs - best(b).runs || sure(a) - sure(b) || near(a) - near(b) || a.need - b.need || a.id.localeCompare(b.id));
    const only = ctx.shop.nearby(o) && home;
    const usual = only ? ranked() : [];
    const rows = ranked(only).map((r, i) => ({ ...r, guided: only && (usual.find((x) => x.id === r.id).job !== r.job || (!i && usual[0].id !== r.id)) ? only : null }));
    return rows.slice(0, Number.isInteger(limit) && limit > 0 ? limit : rows.length).map((r) => { const { count, pay, perHour } = opens(r.id, { legalOnly }); return { ...r, opens: { count, pay, perHour } }; });
  }

  // --- What the player follows ---
  // One thing at a time: the path of the guide, a way to a shop, a run, a way to earn or a job. The notebook has it as { kind, id, since, before }, and beside it for a way, a run and a job where they lead and what was ticked.
  // `before` is what waits. The path of the guide needs no note: it stands behind everything else for as long as the guide is on.
  const bare = ({ from, ...stop }) => stop;
  const wayOfGoal = (g) => [g?.from?.way, g?.from?.id].map((id) => ctx.coach.way(id)).find(Boolean) ?? null;
  /** A goal by its own id, or by that of the way to earn it was made from. */
  const goalOf = (id) => ctx.goal(book.get().goals.find((g) => g.id === id || wayOfGoal(g)?.id === id)?.id ?? id);
  const inOrder = (steps, done) => { const last = steps.findLastIndex((s) => done.includes(s.key)); return steps.map((s, i) => ({ ...s, done: i <= last })); }; // whoever has landed has flown there

  const lineKey = (s, l) => [s.key, l.id, l.shop ?? l.stash].join('/');
  const sumOf = (lines) => lines.reduce((n, l) => n + l.sum, 0);

  /** The way in a note, whatever became of the file. Null when there is none. */
  const wayIn = (way) => { const w = options(way); return Array.isArray(w.stops) ? { ...w, stops: w.stops.filter((s) => options(s).place), done: Array.isArray(w.done) ? w.done : [] } : null; };
  /** The steps of a way or a run, and its stops. A tick belongs to its place, so it stays there when another stop is gone from the data. The flights there are counted from the last one back: those before fall away as soon as they are flown. What is bought stays as much as it is, however little money is left. */
  function legsOf({ stops, amounts, run, done }) {
    const { steps = [], stops: there = [] } = ctx.api.way?.({ stops: stops.map(bare), from: stops[0]?.from ?? null, amounts, run, bought: done.some((key) => /:buy:\d+$/.test(key)), fetch: false }) ?? {};
    const times = {};
    const known = inOrder(steps.toReversed().map((s) => {
      const key = `${there[s.stop].place}:${s.kind}`;
      times[key] = (times[key] ?? 0) + 1;
      return { ...s, key: `${key}:${times[key]}` };
    }).reverse(), done);
    return { steps: known.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l, done: s.done || done.includes(lineKey(s, l)) })) })), stops: there };
  }
  /** The same with the stop that is next, and what was sold so far. A stop where things are only fetched belongs to the way to the next one. */
  function trip(way) {
    const { steps, stops } = way ? legsOf(way) : { steps: [], stops: [] };
    const lit = steps.find((s) => !s.done) ?? steps.at(-1);
    if (!lit) return null;
    const i = (steps.find((s) => s.stop >= lit.stop && s.kind !== 'load') ?? lit).stop;
    const { short, flight } = stops[i];
    const sales = steps.filter((s) => s.kind === 'sell').flatMap((s) => s.lines);
    return { steps, stops, next: stops[i], later: steps.some((s) => s.stop < i && s.kind !== 'load'), fetch: lit.stop < i || (lit.kind === 'load' && lit.lines.length > 0), headline: headlineOf(steps, stops), to: short, flight, sold: sales.length ? { sum: sumOf(sales.filter((l) => l.done)), of: sumOf(sales) } : null };
  }
  const purses = new Map(); // a way or a run by its id -> { of, holds }: the sum that was told at its last tick, and what of its receipts is in it, null when nobody can say
  const moneyTold = () => ctx.game?.money() ?? ctx.coach.player().money;
  const receipt = (steps, isDone = (s, l) => l.done) => steps.flatMap((s) => (Object.hasOwn(PAYS, s.kind) ? s.lines.map((l) => ({ key: lineKey(s, l), done: isDone(s, l), sum: PAYS[s.kind] * l.sum })) : []));
  function purseOf({ id, steps }) {
    if (!purses.has(id)) purses.set(id, { of: moneyTold(), holds: receipt(steps).some((l) => l.done) ? null : new Set() }); // ticked before this start of the helper
    return purses.get(id);
  }
  /**
   * What they have, what is left when everything is bought, below nothing if they lack so much, and what it comes to in the end.
   * Who ticks by hand still has the sum of before written down, so what was ticked since counts until another one is told. Null when that is not known.
   */
  function moneyOn(f) {
    const { of, holds } = purseOf(f);
    const told = moneyTold();
    const lines = receipt(f.steps);
    const since = told !== of || ctx.game?.money() != null ? [] : holds && lines.filter((l) => l.done && !holds.has(l.key));
    if (told == null || !since) return null;
    const all = (list) => list.reduce((n, l) => n + l.sum, 0);
    const now = told + all(since);
    const after = now + all(lines.filter((l) => !l.done && l.sum < 0));
    return { now, after, end: after + all(lines.filter((l) => !l.done && l.sum > 0)) };
  }
  const signOf = (s) => [s.draw, s.way].filter(Boolean).join(' '); // the drawing, "crate up"
  const HANDS_OVER = /^(?:Deliver|Drop|Bring|Return|Hand)/i; // how the game begins a step that comes after the loading
  /** The job that the game tracks right now, if it is this one: `todo` is its step taken apart, null when the game words it another way. */
  function trackedJob(id) {
    const j = ctx.api.game?.().now?.job;
    return j?.id && (j.id === id || ctx.you.named(id).some((m) => m.uuid === j.id)) ? { ...j, todo: taskOf(j.step, ctx.m.spell) } : null;
  }
  /** The last of the drawn steps that is behind them, going by what the game asks for now: it is taken, and what is to be delivered has been loaded. -1 when nobody can tell. */
  function behindThem(steps, job) {
    const last = (is) => steps.findLastIndex(is);
    return !job ? -1 : Math.max(last((s) => s.draw === 'take'), HANDS_OVER.test(job.step ?? '') ? last((s) => s.draw === 'crate' && s.way === 'up') : -1);
  }
  const VIEWS = {
    __proto__: null,
    path() {
      const step = ctx.coach.step(); // its `done` is a sentence: how one sees that it worked
      return step && { id: step.id, title: GUIDE, headline: step.title, steps: [], step: { ...step, doneBy: step.sign }, go: { screen: 'guide', params: {} } };
    },
    /** `params` name the next stop, as every "Show the way" does, and have the whole way for way(). */
    way({ way }) {
      const t = trip(way);
      if (!t) return null;
      const { next: to, later, fetch } = t;
      const stops = way.stops.map(bare);
      return { ...t, title: fetch ? t.headline : `${to.here ? 'Go' : later ? 'Fly on' : 'Fly'} to ${to.short}`, go: { screen: 'way', params: { ...stops.find((s) => s.place === to.place && s.system === to.system), stops, amounts: way.amounts, from: way.stops[0].from ?? null } } };
    },
    run({ id, way }) {
      const t = trip(way);
      if (!t) return null;
      const [[thing, amount = null] = []] = Object.entries(options(way.amounts));
      return { ...t, plan: way.plan ?? null, title: `${ctx.m.catalog.byId.get(thing)?.name ?? 'Cargo'} to ${t.stops.at(-1).short}`, go: { screen: 'sell', params: { tab: 'runs', run: id, amount } } };
    },
    earn({ id, way }) {
      const g = goalOf(id);
      const w = wayOfGoal(g);
      if (!g) return null;
      const go = w ? { screen: ['mining', 'salvage'].includes(w.kind) ? 'mine' : 'jobs', params: { tab: ['mining', 'salvage'].includes(w.kind) ? 'start' : 'ways', way: w.id } } : { screen: 'progress', params: { tab: 'goal', id: g.id } };
      const short = new Map((w ? ctx.coach.list(w.id) : []).filter((s) => s.big).map((s) => [s.text, s]));
      const extra = (s) => ({ keys: [], ...(s && { small: s.small, keys: s.keys, sign: signOf(s), go: s.go }) });
      return { title: g.title, goal: g.id, steps: g.steps.map((s, i) => ({ id: s.id, title: s.head, how: [...(s.tips ?? []), ...(s.finds?.length === 1 && !pointsOf(routeOf(g.id, w?.id), s.id, i + 1).length ? s.finds[0].how : [])], ...extra(short.get(s.text)), ...ctx.cards?.moved(w?.id, i, way), done: s.done, optional: !!s.optional })), go };
    },
    /** One round of mining or salvage. What was refined is sold every few rounds, and on the first one there is nothing yet. */
    dig({ id, way }) {
      const what = ctx.digs.what(id);
      const stop = (how) => way?.stops.find((s) => s.how === how) ?? null;
      const [rocks, refinery, buyer] = ['rocks', 'refinery', 'buyer'].map(stop);
      if (!what || !rocks || !buyer) return null;
      const { lap } = way.loop;
      const sells = what === 'salvage' || (lap > 1 && (lap - 1) % (buyer.every || 1) === 0);
      const [field, shop] = [rocks.name ?? ctx.shop.short(rocks.place), ctx.shop.short(buyer.place)];
      const at = (s) => ({ screen: 'way', params: { place: s.place, system: s.system } });
      const steps = [
        { key: 'go', title: `Fly to ${field}`, sign: 'route', how: [], go: at(rocks) },
        { key: 'fill', title: what === 'mining' ? 'Fill your ship with ore' : 'Scrape hulls until your hold is full', sign: what === 'mining' ? 'ore' : 'wreck', how: [], go: null },
        refinery && { key: 'refine', title: `Have it refined at ${ctx.shop.short(refinery.place)}`, sign: 'refinery', how: [], go: at(refinery) },
        refinery && sells && { key: 'collect', title: 'Pick up what is refined by now', sign: 'crateup', how: ['Orders that are not done yet stay for a later round.'], go: null },
        sells && { key: 'sell', title: `Sell it at ${shop}`, sign: 'trade', how: refinery ? [`${(buyer.goods ?? [buyer.key]).join(', ')}: this shop buys all of them.`] : [], go: at(buyer) },
      ].filter(Boolean).map((s) => ({ keys: [], ...s, done: way.done.includes(s.key) }));
      return { title: `${what === 'mining' ? 'Mining' : 'Salvage'} loop at ${field}`, steps, go: { screen: 'mine', params: { tab: 'loops', dig: id } } };
    },
    /** Whoever changes the star system gets a flight more or less, so a tick belongs to what the step is and not to its number. */
    job({ id, way }) {
      const m = ctx.api.mission(id);
      const times = {};
      const keyOfStep = (s, i) => { const is = [s.draw, s.way, i && s.draw === 'fly' && s.big].filter(Boolean).join(' '); times[is] = (times[is] ?? 0) + 1; return `${is}:${times[is]}`; };
      if (!m) return null;
      const job = trackedJob(id);
      const drawn = m.steps ?? [];
      const behind = behindThem(drawn, job);
      const steps = inOrder(drawn.map((s, i) => ({ title: s.big, how: s.small ? [s.small] : [], keys: [], sign: signOf(s), key: keyOfStep(s, i) })), way?.done ?? []).map((s, i) => ({ ...s, done: s.done || i <= behind }));
      const now = steps.findIndex((s) => !s.done);
      if (job && now >= 0) Object.assign(steps[now], inGame(job, drawn[now]));
      if (now >= 0) steps[now] = onFoot(steps[now], job?.todo ?? null, drawn[now]);
      if (m.trouble) steps.forEach((s, i) => { if (!i || (drawn[i].draw === 'crate' && drawn[i].way === 'down')) steps[i] = { ...s, how: [m.trouble, ...s.how] }; }); // before it is taken, and where it goes wrong
      return { title: m.title, steps, ...(job && { tracked: true }), go: { screen: 'jobs', params: { tab: 'job', id } } };
    },
  };
  const wordsOf = (todo) => `${todo.verb} ${todo.left}${todo.have ? ' more' : ''} ${todo.unit} of ${todo.what} ${todo.how} ${todo.place}`;
  /** The step in the words of the game: "Deliver 2 more SCU of Agricium to Area 18", "3 of 5 delivered". Where it says something else than the drawn step, its sentence stands below that. */
  function inGame({ step, todo }, { draw, way }) {
    if (todo?.left > 0 && HANDS_OVER.test(todo.verb) && draw === 'crate' && way === 'down') return { title: wordsOf(todo), how: todo.have ? [`${todo.have} of ${todo.all} delivered`] : [] };
    return step ? { how: [step] } : {};
  }
  /** The step where goods change hands, with the way on foot to that spot: of the place the game names, or else of the one in the briefing. */
  function onFoot(s, todo, { draw, way, small }) {
    const walk = todo ? todo.left > 0 && ctx.shop.foot(todo) : draw === 'crate' && way === 'down' && wayOfJob({ place: small, unit: 'SCU' });
    return walk ? { ...s, how: [...s.how, ...walk.how, LED.words], keys: [...s.keys, ...LED.keys] } : s;
  }
  /** The step that is next: the first open one that must be done, or one that need not be, once the player has said that they are at it. */
  const stepAt = (goalId, steps) => steps.find((s) => !s.done && s.optional && s.id === book.get().spots[goalId]?.step) ?? steps.find((s) => !s.done && !s.optional);
  /** What a note says today: its steps and the one that is next. Null when none is left, or when nobody knows the thing any more. */
  function seen(note) {
    const view = VIEWS[note.kind]?.(note);
    const steps = view?.steps.map((s, i, { length }) => ({ way: null, sign: null, doneBy: null, n: i + 1, of: length, ...s })) ?? [];
    const step = view?.step ?? (note.kind === 'earn' ? stepAt(view?.goal, steps) : steps.find((s) => !s.done && !s.optional));
    return step ? { ...note, ...view, steps, step } : null;
  }
  /** What is followed, and then what waits for it. */
  function inHand() {
    const { follow: f, way } = book.get();
    const noted = f ? [{ ...f, way }, f.before].filter(Boolean).map((x) => ({ ...x, way: wayIn(x.way) })) : [];
    return [...noted, ...(noted.some((x) => x.kind === 'path') ? [] : [{ kind: 'path' }])].map(seen).filter(Boolean);
  }
  const plain = ({ key, optional, ...step }) => step;
  /** The waypoints of the step that is next, { route, points, n }: `n` of them are behind the player. Null where nobody has described the way. */
  function pointsNow(f) {
    if (f?.kind !== 'earn' || !f.goal) return null;
    const route = routeOf(f.goal, f.id);
    const points = pointsOf(route, f.step.id, f.step.n);
    if (!points.length) return null;
    const spot = book.get().spots[f.goal];
    return { route, points, n: spot?.step === f.step.id ? Math.min(spot.n, points.length - 1) : 0 };
  }
  /**
   * The one thing the player follows, with the step that is next. `headline` is the large line of its page, and on a way `to` and `flight` belong to the next stop.
   * `sold`: what the ticked things on the receipts brought, of all of them, and `money`: { now, after, end }, see moneyOn(). `ask`: nothing was done for it in a day, so are they still at it?
   */
  function followed() {
    const [f, waits] = inHand();
    if (!f) return null;
    const since = f.kind === 'path' ? null : Math.max(f.since ?? 0, f.goal ? book.get().touched[f.goal] ?? 0 : 0) || null; // null as well when nobody can say
    return {
      kind: f.kind, id: f.id, title: f.title, headline: f.headline ?? f.title, to: f.to ?? null, flight: f.flight ?? null, sold: f.sold ?? null, money: LEADS.includes(f.kind) ? moneyOn(f) : null, ...(f.kind === 'run' && { plan: f.plan }), ...(f.way?.loop && { loop: { ...f.way.loop, of: f.kind === 'dig' ? 1 : f.way.loop.key.split('-').length } }), ...(f.goal && { goal: f.goal }), ...(f.tracked && { tracked: true }),
      step: plain(f.step), ...((p) => p && { point: { ...p.points[p.n], n: p.n + 1, of: p.points.length } })(pointsNow(f)), ...((r) => r && { map: r.id.replace(/^way:/, '') })(f.kind === 'earn' && routeOf(f.goal, f.id)), ...((to) => to && f.kind === 'earn' && { back: to.title })(backTo()), n: f.step.n, of: f.step.of, steps: f.kind === 'path' ? null : f.steps.map(plain), go: f.go,
      since, ask: since !== null && ctx.now() - since >= DAY, waits: waits ? { kind: waits.kind, id: waits.id, title: waits.title } : null,
    };
  }

  const nowTracked = () => { const j = ctx.api.game?.().now?.job; return j ? { ...j, key: j.id ?? j.title } : null; };
  const MARKER = 'Follow the marker of the job in the game.';
  const MOST = 8; // sentences on a small card
  let gave = null; // the tracked job that made room on the card for what they started to follow after it
  /** Where the game's sentence sends them, as { place, system }: only a place the lists know under that name. */
  function goesTo(step, todo) {
    const name = todo?.place ?? /\b(?:to|at|from|near) (?:the )?([^,.]+)/.exec(step ?? '')?.[1];
    const p = name && ctx.shop.place({ place: name });
    const bareName = (text) => keyOf(text).replace(/ /g, '');
    return p && bareName(name).length > 3 && bareName(p.name).startsWith(bareName(name)) ? { place: [p.name, p.around].filter((x) => typeof x === 'string' && x).join(', '), system: p.system } : null;
  }
  /**
   * The job that the game tracks, for the card, without anybody having pressed for it: what the game asks for now, where that is, how one gets there and how it is done, and what comes after it. What is followed goes on under it and is not touched.
   * Null when no job is tracked, when they switched it off, and when they started to follow something else after it. An activity that it belongs to has the card itself: its waypoints say more.
   */
  function tracked() {
    const j = ctx.settings.get().jobCard ? nowTracked() : null;
    if (!j || j.key === gave || onWay(j)) return null;
    const m = j.id ? ctx.api.mission(j.id) : null;
    const drawn = m?.steps ?? [];
    const open = drawn.slice(behindThem(drawn, j) + 1);
    const todo = taskOf(j.step, ctx.m.spell);
    const kind = j.step ? saidOf(j.step) : open[0] ? drawnOf(open[0]) : null;
    const at = kind ? open.findIndex((s) => drawnOf(s) === kind) : -1;
    const line = ({ big, small }) => (small ? `${big}, ${small}` : big);
    const title = todo?.left > 0 ? wordsOf(todo) : j.step ?? (open[0] ? line(open[0]) : j.title);
    const to = goesTo(j.step, todo);
    const here = ctx.game?.here?.();
    const near = to && here?.live && here.system ? isAt(to, here) : null; // null when nobody can say
    const walk = to && near !== false && ['up', 'down'].includes(kind) && ctx.shop.foot({ place: to.place, unit: todo?.unit ?? 'SCU' });
    const trip = to && !near && !walk ? ctx.api.way({ stops: [{ place: to.place, system: to.system }] })?.steps.filter((s) => ['route', 'jump', 'fly', 'land'].includes(s.kind)) ?? [] : [];
    const jump = trip.findIndex((s) => s.kind === 'jump');
    const flight = jump < 0 ? trip : trip.slice(0, jump + 1); // into the next star system first. What comes then is told there
    const act = showHow(walk && kind === 'up' ? 'fetch' : kind, { answer: ctx.api.coachAnswer, drawn: open[at] ?? null, flies: !!ctx.api.game().now.ship?.pilot });
    const [ways, keys] = flight.length ? [flight.flatMap((s) => s.how), flight.flatMap((s) => s.keys)]
      : [[...(walk ? [...walk.how, LED.words] : j.step ? [MARKER] : []), ...(kind === 'fly' && near ? [] : act.how)], [...(walk ? LED.keys : []), ...act.keys]];
    const known = kind || flight.length;
    const then = open[(at >= 0 ? at : j.step ? -1 : 0) + 1];
    const wait = flight.length && (kind !== 'fly' || jump >= 0) ? 'When you are there, this card shows how it goes on.' : null;
    return {
      key: j.key, id: j.id, title: j.title, go: j.id ? { screen: 'jobs', params: { tab: 'job', id: j.id } } : null,
      step: {
        id: `job:${j.key}:${title}:${flight.length ? (jump < 0 ? 'away' : 'jump') : 'there'}`, title, job: title === j.title ? null : `${j.title}${j.total > 0 ? `, ${j.done} of ${j.total} done` : ''}`,
        how: [ctx.warn.now(j.id, todo), m?.trouble, ...(title === j.title ? ['Press F1 and open Contracts. The job says there what to do.'] : known ? ways : [MARKER])].filter(Boolean).slice(0, MOST),
        keys, way: to ? [to.place, near ? 'you are here' : wayWords(ctx.shop.flight(to))].filter(Boolean).join(': ') : null, then: wait ?? (then ? line(then) : null),
        sign: null, doneBy: null, ticks: 'Goes on by itself with the job', n: null, of: null, done: false,
      },
    };
  }

  /** Does this job belong to the activity they follow? */
  function onWay(j) {
    const [f] = inHand();
    const route = f?.kind === 'earn' ? routeOf(f.goal, f.id) : null;
    return !!route && acceptedAt(j.title).some((x) => x.route === route);
  }
  let joined = null; // the job whose activity was brought up for them. Whoever puts that away is not asked again
  /** The game tracks a contract that belongs to an activity: its way comes onto the card, unless they are at something else. What had to be done to get the contract is behind them. */
  function join(j) {
    if (!j) { joined = null; return; }
    if (!ctx.settings.get().jobCard || j.key === gave) return;
    const [f] = inHand();
    const all = acceptedAt(j.title);
    if (joined !== j.key && all.length === 1 && (!f || f.kind === 'path')) { joined = j.key; follow({ kind: 'earn', id: all[0].route.id.replace(/^way:/, '') }); }
    const [g] = inHand();
    const x = g?.kind === 'earn' && all.find((y) => y.route === routeOf(g.goal, g.id));
    if (!x || took === j.key) return;
    took = j.key; // once for each contract, so that a step back stays
    const steps = ctx.goal(g.goal).steps;
    const at = steps.findIndex((s, i) => s.id === x.step || String(i + 1) === x.step);
    const now = steps.findIndex((s) => s.id === g.step.id);
    if (at < now || (at === now && (pointsNow(g)?.n ?? 0) > x.n)) return;
    const last = x.n === x.route.steps[x.step].length - 1;
    beAt({ id: g.id, step: steps[at].id, n: last ? x.n : x.n + 1 });
    if (last) stepDone();
  }
  let took = null; // the contract that was seen last

  let lending = null; // the answer of Help that was put on the card over the game, by its id
  /**
   * What only borrows that card until somebody hides it, with a `step` like the others: an answer of Help. What is followed goes on under it, and followed() and Home say nothing of it.
   * `back`: the title of the step that comes back then. Null when nothing is lent.
   */
  function lent() {
    const a = lending && ctx.api.coachAnswer(lending);
    if (!a) return null;
    const { id, title, short, steps, keys } = a;
    return { kind: 'answer', id, title, step: { id, title, way: null, how: steps.length ? steps : [short], keys, sign: null, doneBy: null, n: null, of: null, done: false }, back: followed()?.step.title ?? null };
  }
  function lend(id) { lending = id; tell(); }

  let stopped = null; // what was stopped last, for whoever goes back to it
  const undos = []; // one for each tick since something else was followed
  /** Writes down what is followed from now on, and what waits. */
  function note(f, before = null) {
    const slim = ({ kind, id, since, way }) => ({ kind, id, since, way: way ?? null });
    book.setFollow(f && { ...slim(f), before: before && slim(before) });
    book.setWay(f?.way ?? null);
  }
  const changed = () => { ctx.emit('book', null); return followed(); };

  /** What `follow` was asked for, as a note without ticks. Null if nobody knows that. Of a way and a run it keeps what way() says is to be kept, and where it began with the first stop, so that the steps stay the same. */
  function wanted({ kind, id: asked, stops, amounts = null, from: at = null, again = false }) {
    const id = typeof asked === 'string' ? asked : null;
    const way = (more) => ({ kind, stops: [], amounts: null, run: null, done: [], since: ctx.now(), ...more });
    if (kind === 'path') return { kind, id: null };
    if (kind === 'earn') { const g = goalOf(id); const w = wayOfGoal(g) ?? ctx.coach.way(id); return g || w ? { kind, id: w?.id ?? g.id, way: (w && ctx.cards?.plan(w.id)) || null } : null; }
    if (kind === 'dig') { const { id: is, ...own } = ctx.digs.way(id) ?? {}; return is ? { kind, id: is, way: own } : null; }
    if (kind === 'job') return id && { kind, id, way: way() };
    if (kind !== 'way' && (kind !== 'run' || !id)) return null;
    const run = kind === 'run' ? id : null;
    const bought = !!run && !again && [...inHand(), stopped].some((x) => x?.kind === 'run' && x.id === run && x.way?.done.some((key) => /:buy:\d+$/.test(key))); // then the amount is what lies in the hold, whatever the shelf says
    const { follow: kept, from } = ctx.api.way?.({ stops, amounts, run, bought, from: at }) ?? {};
    if (!kept) return id && { kind, id, way: null };
    const [first, ...rest] = kept.stops;
    return { kind, id: id ?? kept.id, way: way({ stops: [from ? { ...first, from } : first, ...rest], amounts: kept.amounts, run }) };
  }
  /** The goal of a way to earn is made when somebody follows it for the first time. One that is done begins again. */
  function begin(id) {
    const g = goalOf(id);
    const list = ctx.coach.list(id);
    if (!g) ctx.addGoal({ title: ctx.coach.way(id).name, steps: list.map(({ text, tips, done }) => ({ text, tips, done })), from: { screen: 'coach', tab: 'money', id } });
    else if (g.steps.every((s) => s.done || s.optional)) for (const s of g.steps) if (s.done && !s.follows && !list.some((x) => x.done && x.text === s.text)) ctx.tickOff(g.id, s.id, false);
  }
  /** Makes this the thing that is followed. What was followed until now waits, and what is waiting or was stopped comes back with its ticks. An answer of Help is only lent the card, see lent(). */
  function follow(o) {
    const { kind, id } = options(o);
    if (kind === 'answer') { if (ctx.api.coachAnswer(id)) lend(id); return lent(); }
    const round = kind === 'run' && options(o).loop ? ctx.loops.begin(options(o).loop) : null; // a trade loop is one run after the other
    if (options(o).loop && !round) return followed();
    const want = wanted(round ? { kind, id: round.run, amounts: round.amounts } : options(o));
    if (!want) return followed();
    const now = inHand();
    const old = [...now, stopped].find((x) => x && x.kind === want.kind && (x.id === want.id || x.kind === 'path'));
    const [before = null] = now.filter((x) => x !== old && x.kind !== 'path');
    const next = { ...want, since: ctx.now(), way: want.way && old?.way && want.kind !== 'earn' ? { ...want.way, done: old.way.done, since: old.way.since, ...(want.kind === 'dig' && old.way.loop && { loop: old.way.loop }) } : (want.kind === 'earn' && old?.way) || (want.way ?? old?.way ?? null) }; // a way to earn goes on to the places it began with
    if (want.kind === 'run' && next.way && (round || old?.way?.loop)) next.way = { ...next.way, loop: round?.loop ?? old.way.loop };
    if (want.kind === 'path' ? !before || !ctx.coach.step() : want.kind !== 'earn' && (LEADS.includes(want.kind) && !next.way || !seen(next))) return followed();
    undos.length = 0;
    if (!next.way?.done.length) purses.delete(next.id);
    lending = null; // what was started last stands on the card
    const j = nowTracked();
    gave = j && !(want.kind === 'job' && trackedJob(want.id)) ? j.key : null;
    if (old === stopped) stopped = null; // it is in hand again
    const put = want.kind === 'run' && next.way?.done.some((key) => /:buy:\d+$/.test(key)) && !next.way.done.some((key) => /:sell:\d+$/.test(key)) ? old?.way?.amounts : null; // bought already, and they put the amount right
    book.once(() => { if (want.kind === 'earn') begin(want.id); for (const [id, was] of Object.entries(put ?? {})) ctx.hold?.corrected(id, was, next.way.amounts?.[id] ?? was); note(next, before); keepPassed(); });
    if (ahead().length) undos.length = 0; // a thing begins there, nothing was done
    return changed();
  }
  /** Stops it. What waited is on again. With { kind: 'answer' } only the card is given back. */
  function unfollow(o) {
    if (options(o).kind === 'answer') { lend(null); return followed(); }
    const [f, waits] = inHand();
    if (!f || (f.kind === 'path' && !waits)) return followed();
    if (f.kind !== 'path') stopped = f;
    undos.length = 0;
    gave = null;
    book.once(() => note(waits && waits.kind !== 'path' ? waits : null));
    return changed();
  }
  /**
   * Ticks the step that is next, or the one with the number `n`: with it a second press on the same button ticks nothing. On a way and in a job all before it are done with it, and `on: false` opens it and all after it again. After the last step what waited is on again.
   * `point` is the number of the waypoint that was reached, for a button that must not count twice; without it and without `n` it is the one that is next. Only the last waypoint ticks the step.
   * With `line`, its place in `lines` from 0 on, it is one thing on the receipt, "Sold", and the last of them ticks the step. What is sold goes off the player's lists. `undo: true` takes the last tick back.
   */
  function stepDone(o) {
    const { n, line, point, on = true, undo = false } = options(o);
    if (undo) { const back = undos.pop(); if (!back) return followed(); book.once(back); return changed(); }
    const [f, waits] = inHand();
    const first = n === undefined && line === undefined && on ? ctx.cards?.part(f) : null; // what the card has to say before that step
    if (first) {
      const { way } = book.get();
      canUndo(() => book.setWay(way));
      book.setWay({ kind: 'earn', stops: [], ...way, done: [...(way?.done ?? []), first] });
      return changed();
    }
    const p = (n === undefined || point !== undefined) && line === undefined && on ? pointsNow(f) : null;
    if (point !== undefined && (p?.n !== point - 1 || (n !== undefined && n !== f.step.n))) return followed();
    if (p && p.n < p.points.length - 1) { // the next waypoint of this step
      asOne(() => goOn(f, p.n + 1));
      return changed();
    }
    const s = n === undefined || n === f?.step.n ? f?.step : f?.steps.find((x) => x.n === n); // of the path of the guide only the step that is next is there
    const thing = line === undefined ? s : Number.isInteger(line) ? s?.lines?.[line] : null;
    if (!thing || thing.done === !!on || (f.kind === 'path' && !on)) return followed();
    const tick = () => put([f, waits], s, !!on, { line: thing === s ? null : thing });
    if (on && thing === s) asOne(tick); else tick();
    return changed();
  }
  /** Something that was ticked, and the waypoints that are behind the player with it: one Undo takes both back. */
  function asOne(tick) {
    const was = undos.at(-1);
    tick();
    const own = undos.at(-1);
    if (own === was || own === over?.back || !ahead().length) return;
    const [auto] = undos.splice(-1);
    undos.pop();
    canUndo(() => { auto(); own(); }, own.of);
  }
  /** So many waypoints of the step that is next are behind the player. */
  function goOn(f, n) {
    const was = book.get().spots[f.goal] ?? null;
    canUndo(() => book.setSpot(f.goal, was), mineOf(f));
    book.once(() => { book.setSpot(f.goal, { step: f.step.id, n }); book.touch(f.goal, ctx.now()); });
  }
  /** Leaves out the waypoints that only lead to where the game sees the player already. */
  function ahead(here = ctx.game?.here?.()?.live ? { ...ctx.game.here(), landed: ctx.game.landed?.() ?? null } : null) {
    const hand = inHand();
    const [f] = hand;
    const p = here && pointsNow(f);
    const n = p ? reached(p.points, p.n, here) : 0;
    if (!p || n === p.n) return [];
    if (n >= p.points.length) return pass(hand, f.step);
    const gone = p.points.slice(p.n, n).map((x) => ({ id: null, title: x.at }));
    goOn(f, n);
    return gone;
  }

  /** The step before the one that is next, which can be opened again. What follows a rank ticks itself off, so nobody can go back to it. */
  function before(g, at) {
    const now = g.steps.findIndex((s) => s.id === at);
    return g.steps.slice(0, now < 0 ? g.steps.length : now).findLast((s) => s.done && !s.follows) ?? null;
  }
  /** Where one step back leads in a goal: to the waypoint before, or to the last one of the step before. */
  function backIn(g, wayId = wayOfGoal(g)?.id ?? null) {
    const route = routeOf(g.id, wayId);
    const at = stepAt(g.id, g.steps) ?? null;
    const spot = book.get().spots[g.id];
    const points = at ? pointsOf(route, at.id, g.steps.indexOf(at) + 1) : [];
    const n = spot && spot.step === at?.id ? Math.min(spot.n, points.length - 1) : 0;
    if (n > 0) return { step: at, open: false, n: n - 1, title: points[n - 1].at };
    const s = before(g, at?.id);
    if (!s) return null;
    const there = pointsOf(route, s.id, g.steps.indexOf(s) + 1);
    return { step: s, open: true, n: Math.max(0, there.length - 1), title: there.at(-1)?.at ?? s.head ?? s.text };
  }
  let over = null; // what takes back the last step of a thing, which is no longer in hand then
  /** What one step back would do now: { title, go }, or null at the very beginning. With `goal` it is asked for that one, followed or not. */
  function backTo(asked = null) {
    const [f] = inHand();
    if (asked && f?.goal !== asked) { const g = ctx.goal(asked); return g ? inGoal(g) : null; }
    if (over && undos.at(-1) === over.back) return { title: over.title, go: () => undos.pop()() };
    if (!f) return null;
    if (f.kind === 'earn') {
      const first = f.way?.done.at(-1);
      if (first === `first:${f.step.n}`) { const { way } = book.get(); return { title: f.step.title, go: () => book.setWay({ ...way, done: way.done.slice(0, -1) }) }; }
      return inGoal(ctx.goal(f.goal), f.id);
    }
    const last = f.kind === 'path' ? null : f.steps.findLast((s) => s.done && s.n < f.step.n);
    if (undos.at(-1)?.of === mineOf(f)) return { title: last?.title ?? ctx.coach.before()?.title ?? f.step.title, go: () => undos.pop()() };
    if (f.kind === 'path') { const s = ctx.coach.before(); return s && { title: s.title, go: () => ctx.coach.mark(s.id, 'undo') }; }
    if (!last || (f.tracked && !f.way?.done.includes(last.key))) return null; // what the game has ticked it would tick again
    return { title: last.title, go: () => put(inHand(), f.steps.find((s) => s.n === last.n), false) };
  }
  function inGoal(g, wayId) {
    const to = backIn(g, wayId);
    return to && { title: to.title, go: () => { if (to.open) ctx.tickOff(g.id, to.step.id, false); book.setSpot(g.id, { step: to.step.id, n: to.n }); } };
  }
  /** One step back, or one waypoint where the way is told in those. It works after a restart too. Gives { title } of where they are again, or null when there is nothing before. */
  function stepBack(o) {
    const { goal = null } = options(o);
    const to = backTo(typeof goal === 'string' ? goal : null);
    if (!to) return null;
    book.once(to.go);
    undos.length = 0; // what was done after it is gone
    over = null;
    changed();
    return { title: to.title };
  }
  /** The player says at which waypoint they are: `id` is the goal or the way, `step` the id or the number of its step and `n` the waypoint, from 0 on. What comes before it is done, and nothing after it. Whoever says so is at it, so it is followed from then on. */
  function beAt(o) {
    const { id, step, n } = options(o);
    if (!pointsOf(typeof id === 'string' ? routeOf(id, id) : null, step, step)[n]) return followed();
    if (inHand()[0]?.id !== id) follow({ kind: 'earn', id });
    const g = goalOf(id);
    const at = g?.steps.findIndex((s, i) => s.id === step || i + 1 === step) ?? -1;
    if (at < 0) return followed();
    const was = { ticks: g.steps.map((s) => s.done), spot: book.get().spots[g.id] ?? null };
    const set = (done) => g.steps.forEach((s, i) => { if (!s.follows && done[i] !== ctx.goal(g.id).steps[i].done) ctx.tickOff(g.id, s.id, done[i]); });
    canUndo(() => { set(was.ticks); book.setSpot(g.id, was.spot); });
    book.once(() => { set(g.steps.map((s, i) => (i < at ? s.done || !s.optional : false))); book.setSpot(g.id, { step: g.steps[at].id, n }); });
    return changed();
  }
  /** Ticks this step of the thing in hand, or one line of its receipt, or opens it again. `told`: the player says so, and not only the game. Whoever calls this tells the others. */
  function put([f, waits], s, on, { line = null, told = true, paid = null } = {}) {
    const { follow: was, way } = book.get();
    const at = f.steps.indexOf(s);
    const ticked = line ? s.lines.filter((l) => (l === line ? on : l.done)) : [];
    const whole = line ? ticked.length === s.lines.length : on;
    const done = [...f.steps.slice(0, at + (whole ? 1 : 0)).map((x) => x.key), ...(whole ? [] : ticked.map((l) => lineKey(s, l)))];
    const isDone = (x, l) => f.steps.indexOf(x) < at || (x === s && (whole || ticked.includes(l)));
    const sales = told ? f.steps.filter((x) => x.kind === 'sell').flatMap((x) => x.lines.filter((l) => l.done !== isDone(x, l)).map((l) => [x, l])) : [];
    const cargo = told || paid ? f.steps.flatMap((x) => (x.kind === 'buy' || x.kind === 'sell' ? x.lines.filter((l) => l.cargo && l.done !== isDone(x, l)).map((l) => ({ kind: x.kind, id: l.id, scu: paid?.scu ?? l.amount, sum: l.sum, key: `${f.id}|${lineKey(x, l)}`, place: { place: f.stops[x.stop].place, system: f.stops[x.stop].system } })) : [])) : []; // what the game only saw them fly past nobody has paid
    const once = f.kind === 'earn' && on && f.steps.every((x) => x === s || x.done || x.optional) ? ctx.coach.onceJobs(f.id) : []; // done with the last step, for good
    const mark = {
      path: (is) => ctx.coach.mark(s.id, is ? 'done' : 'undo'),
      earn(is) { ctx.tickOff(f.goal, s.id, is); const after = f.steps[at + 1]; if (is && s.optional && after?.optional && !after.done && pointsOf(routeOf(f.goal, f.id), after.id, after.n).length) book.setSpot(f.goal, { step: after.id, n: 0 }); /* whoever does one that need not be goes on to the next */ if (once.length) ctx.you.typed.setDid(once, is); },
    }[f.kind];
    const next = { ...f, since: ctx.now(), way: f.way && { ...f.way, done: f.kind === 'earn' ? [] : done } }; // the ticks of a way to earn stand at its goal
    const live = ctx.game?.money() != null; // then what is ticked now is in that sum, too
    if (LEADS.includes(f.kind) && (live || purseOf(f).of !== moneyTold())) purses.set(f.id, { of: moneyTold(), holds: new Set(receipt(f.steps, live ? isDone : undefined).filter((l) => l.done).map((l) => l.key)) });
    const then = f.way?.loop && on && !seen(next) ? (f.kind === 'dig' ? roundAfter(f) : flightAfter(f, paid)) : null;
    const forget = f.kind === 'dig' && on && s.key === 'fill' && f.way.done.includes('go') ? ctx.digs.filled(f.id, ctx.now() - f.since) : null; // since they were there
    let aboard = null;
    const spot = f.goal ? book.get().spots[f.goal] ?? null : null;
    canUndo(() => { forget?.(); mark?.(!on); sell(f, sales, !on); aboard?.(); book.setFollow(was); book.setWay(way); if (f.goal) book.setSpot(f.goal, spot); }, on ? mineOf(f) : null); // before it is saved: with a full disk it counts all the same
    book.once(() => {
      mark?.(on);
      sell(f, sales, on);
      aboard = ctx.hold?.ticked(cargo, on, paid?.sum ?? null);
      if (f.kind !== 'path') if (seen(next)) note(next, waits?.kind === 'path' ? null : waits); else { over = { back: undos.at(-1), title: s.title }; note(then ?? (waits && waits.kind !== 'path' ? waits : null), then && waits?.kind !== 'path' ? waits : null); if (f.kind === 'run') sold = { f, at: ctx.now() }; }
    });
  }
  /** The next round of mining or salvage, as a note: the same places with the prices of today. */
  function roundAfter(f) {
    const { id, ...way } = ctx.digs.way(f.id) ?? {};
    const loop = { ...f.way.loop, lap: f.way.loop.lap + 1 };
    return { kind: 'dig', id: id ?? f.id, since: ctx.now(), way: { ...(id ? way : f.way), done: [], since: ctx.now(), loop: { ...loop, key: id ?? f.id } } };
  }
  /** The next flight of the loop, once this one is sold, as a note. It begins where they stand. Null when no flight of it pays any more: then the loop is over. */
  function flightAfter(f, paid) {
    const sums = (kind) => f.steps.filter((s) => s.kind === kind).reduce((n, s) => n + sumOf(s.lines), 0);
    const money = paid ? moneyTold() : moneyOn(f)?.end ?? moneyTold(); // of a tick by hand the money is still to come
    const { key, n, lap, made } = f.way.loop;
    const next = ctx.loops.onward({ key, n, lap, made: made + sums('sell') - sums('buy'), run: f.id }, { money });
    const { place, system, placeId = null } = f.stops.at(-1);
    const want = next && wanted({ kind: 'run', id: next.run, amounts: next.amounts, from: { place, system, placeId }, again: true });
    if (!want?.way) return null;
    purses.delete(want.id);
    return { ...want, since: ctx.now(), way: { ...want.way, loop: { ...next.loop, ...(f.way.loop.was && { was: f.way.loop.was }) } } };
  }
  let sold = null; // the run whose last step was ticked last, { f, at }: the money for it can come after that
  const taken = new Map(); // the key of a sale -> what it took off the lists
  /** Takes what was sold off the list "What I have" and out of the notes on where things lie, or puts it back: first what was fetched for it, then what lay in their ship or where it was sold. What was bought on the way stood on neither. */
  function sell(f, sales, on) {
    const goods = (kind) => f.steps.filter((x) => x.kind === kind).flatMap((x) => x.lines);
    const before = { selling: ctx.settings.get().selling, stash: book.get().stash };
    let now = before;
    for (const [s, l] of sales) {
      const key = `${f.id}|${lineKey(s, l)}`;
      if (on && !goods('buy').some((x) => x.id === l.id)) {
        const lying = ctx.api.stash().filter((x) => x.entryId === l.id && (!x.placeId || x.placeId === f.stops[s.stop].placeId));
        const { took, ...rest } = take(now, { id: l.id, amount: l.amount, notes: [...new Set([...goods('load').filter((x) => x.id === l.id).map((x) => x.stash), ...lying.map((x) => x.id)])] });
        taken.set(key, took);
        now = rest;
      } else if (!on && taken.has(key)) {
        now = give(now, taken.get(key));
        taken.delete(key);
      }
    }
    if (now.selling !== before.selling) ctx.api.setSettings({ selling: now.selling });
    if (now.stash !== before.stash) book.setStash(now.stash);
  }
  const mineOf = ({ kind, id }) => (kind === 'path' ? kind : `${kind}|${id}`);
  /** `of` is what was ticked. A step back takes only a tick of what is followed away, and never one that opened something. */
  function canUndo(back, of = null) { back.of = of; undos.push(back); if (undos.length > UNDOS) undos.shift(); }
  /** Ticks the steps of the guide that the game saw done, and says which those were. One Undo takes them all back. */
  function passed(ids) {
    const { at } = book.get().coach;
    const steps = ctx.coach.see(ids) ?? [];
    if (steps.length) canUndo(() => { for (const { id } of steps) ctx.coach.mark(id, 'undo'); book.setCoach({ at }); }, 'path');
    return steps;
  }
  /** Is this place where the game sees them? What trades is found as everywhere. A cave, a belt and a gate without a shop have only their name, and on a moon they are wherever on it they stand. */
  function isAt(to, { at, system, around, path }) {
    if (system !== to.system) return false;
    if (at === to.place) return true;
    if (at && !around) return !!ctx.shop.flight(to, { from: { place: at, system } })?.here;
    const [name, ...on] = to.place.split(', ').map(keyOf);
    const said = path.split(', ').filter((x) => x !== system).map(keyOf);
    const i = said.indexOf(name);
    return i >= 0 && (!on.length || on.some((x) => said.includes(x, i + 1))); // more than one moon has a "Derelict Outpost"
  }
  /** The same for the way they follow: the star system they have come to, the place, and that their ship stands there. On foot it stands somewhere. Whoever comes to the next stop is done with the one before. */
  function see(here) {
    const { system, landed } = here;
    const hand = inHand();
    const [f] = hand;
    if (f?.kind === 'earn') return ctx.cards?.arrived(f, here) ? pass(hand, f.step) : ahead(here);
    if (f?.kind === 'dig' && f.step.key === 'sell' && partly === roundOf(f)) return here.landed === false || !isAt(f.way.stops.find((x) => x.how === 'buyer'), here) ? pass(hand, f.step) : [];
    if (f?.kind === 'dig') return (here.landed !== true && ctx.cards?.arrived(f, here)) || (f.step.key === 'fill' && here.landed === true && ctx.now() - f.since >= FILLED && f.way.stops.some((x) => x.how !== 'rocks' && isAt(x, here))) ? pass(hand, f.step) : []; // landed at the refinery or the shop their hold is full. A field and a station can have the same name
    if (here.off && tookOff(f, here.off)) return pass(hand, f.step);
    const next = f?.steps.find((s) => !s.done && s.doneBy);
    if (!next || !system) return [];
    const { stop } = next;
    const left = f.steps.filter((s) => s.stop === stop && !s.done);
    const goal = f.stops[stop];
    const there = [goal, f.steps.findLast((s) => s.stop === stop && s.to)?.to].some((to) => to && isAt(to, here)); // of a mining area it is one point of it
    const is = { place: ({ to }) => there || (!!to && isAt(to, here)), landed: () => there && landed !== false, jump: () => system === goal.system };
    const jumps = left.filter((s) => s.doneBy === 'jump');
    const began = (stop ? f.stops[stop - 1] : f.way.stops[0].from)?.system;
    const s = left.findLast((x) => is[x.doneBy]?.(x)) ?? (jumps.length > 1 && began && system !== began ? jumps[0] : null); // half of the way through two jump points
    return s ? pass(hand, s) : [];
  }
  /** Has the ship with what they bought for this run just left the place where they bought it? Then it is loaded. Another ship says nothing. */
  function tookOff(f, { ship, from }) {
    const s = f?.kind === 'run' && f.step.kind === 'load' ? f.step : null;
    const bought = s ? f.steps.filter((x) => x.kind === 'buy' && x.stop === s.stop && x.done).flatMap((x) => x.lines.map((l) => l.id)) : [];
    return !!s && !!from?.system && isAt(f.stops[s.stop], from) && !!ctx.hold?.holds(ship, bought);
  }
  /** `paid`: { sum, scu } of the payment that did it, `scu` where it was another amount than planned. */
  function pass(hand, s, line = null, told = false, paid = null) {
    put(hand, s, true, { line, told, paid });
    if (line && s.lines.some((l) => l !== line && !l.done)) return [{ id: null, title: line.name }];
    return hand[0].steps.filter((x) => !x.done && x.n <= s.n).map((x) => ({ id: null, title: x.title }));
  }
  /** A way that was begun before anybody knew where they are begins where they are seen first. */
  function begins() {
    const { follow: f, way } = book.get();
    const at = f && LEADS.includes(f.kind) && way?.stops[0] && !way.stops[0].from ? ctx.shop.from() : null;
    if (at?.system) book.setWay({ ...way, stops: way.stops.map((s, i) => (i ? s : { ...s, from: { place: at.place, system: at.system, placeId: at.placeId ?? null } })) });
  }
  ctx.on('settings', begins);
  /** Do they stand where this step is done? On a planet or a moon the game may name no more than that. Where it names nothing, the way there has to be ticked. */
  function shopsAt(f, s) {
    const [here, to] = [ctx.game.here(), f.stops[s.stop]];
    if (!here?.live || !here.system) return f.step === s;
    return isAt(to, here) || (here.around && here.system === to.system && to.place.split(', ').slice(1).map(keyOf).includes(keyOf(here.at.split(', ')[0])));
  }
  /** So much money is gone at once. Is it about what one of the things costs that are bought or rented at the stop where they are, or all that is left of them, they have it. */
  let partly = null; // the round on which some of the ore is sold already
  const roundOf = (f) => `${f.id}|${f.way.loop.lap}`;
  function spent(sum) {
    const hand = inHand();
    const [f] = hand;
    if (f?.kind === 'dig') { const last = f.way.stops.find((x) => x.how === 'buyer'); if (f.step.key !== 'sell' || !ctx.cards?.paid(f, sum)) return []; if (last.goods?.length > 1) { partly = roundOf(f); return []; } return pass(hand, f.step); } // one ore after the other is sold: the round is over when they leave
    if (f?.kind === 'earn') return ctx.cards?.paid(f, sum) ? pass(hand, f.step) : [];
    if (sum < 0) return earned(hand, -sum);
    if (!(sum > 0)) return [];
    const s = f?.steps.find((x) => !x.done && x.stop === f.step.stop && (x.kind === 'buy' || x.kind === 'rent'));
    if (!s) return more(hand, sum);
    if (!shopsAt(f, s)) return [];
    const open = s.lines.filter((l) => !l.done);
    const off = ({ cost }) => Math.abs(sum - cost) / cost;
    const [best] = [{ cost: sumOf(open), line: null }, ...open.map((line) => ({ cost: line.sum, line }))].filter((x) => x.cost > 0 && off(x) <= NEARLY).sort((a, b) => off(a) - off(b));
    return best ? pass(hand, s, best.line, false, { sum }) : f.kind === 'run' ? part(hand, s, sum) : [];
  }
  let income = { of: null, sum: 0 }; // what one counter has paid so far: it may take a load in parts
  /** So much money has come in at once, where they were to sell. Is it about what one of the goods brings or all of them, at once or bit by bit, they are sold, as if the player had said so. */
  function earned(hand, sum) {
    const [f] = hand;
    const s = f?.step.kind === 'sell' && ctx.game.here()?.live && shopsAt(f, f.step) ? f.step : null;
    if (!s) return [];
    const open = s.lines.filter((l) => !l.done);
    const of = `${f.id}|${s.key}|${open.length}`;
    income = { of, sum: sum + (income.of === of ? income.sum : 0) };
    const [best] = [{ worth: sumOf(open), line: null }, ...open.map((line) => ({ worth: line.sum, line }))].flatMap((x) => [sum, income.sum].map((got) => ({ ...x, off: Math.abs(got - x.worth) / x.worth }))).filter((x) => x.worth > 0 && x.off <= NEARLY).sort((a, b) => a.off - b.off);
    return best ? pass(hand, s, best.line, true, { sum }) : [];
  }
  const SAYS = (got, plan, l) => `You bought about ${got} of ${plan} SCU of ${l.name}. The run goes on with that.`;
  /** A run whose shop had less than planned, or was dearer than the report: by the reported price what they paid says how much it was, and the next step is on. */
  function part(hand, s, sum) {
    const [f] = hand;
    const [l] = s.lines;
    if (!l?.cargo || sum < LITTLE * l.sum || sum > DEAR * l.sum) return [];
    const got = roundTo(sum / l.price, f, l);
    if (got >= l.amount) return pass(hand, s, null, false, { sum });
    const steps = pass([{ ...f, way: { ...f.way, amounts: { ...f.way.amounts, [l.id]: got }, plan: l.amount } }, hand[1]], s, null, false, { sum, scu: got });
    const [marked, back] = [ctx.api.shelf?.(f.id), undos.pop()];
    canUndo(() => { back(); empty(f.id, marked); });
    empty(f.id, true);
    return [...steps.slice(0, -1), { ...steps.at(-1), says: SAYS(got, l.amount, l) }];
  }
  /** They are still there and buy more of it. What the loading costs is no cargo. */
  function more([f, waits], sum) {
    const plan = f?.kind === 'run' ? f.way?.plan : null;
    const s = plan && f.steps.find((x) => x.kind === 'buy');
    const [l] = s?.lines ?? [];
    if (!l || f.step.stop > s.stop + 1 || f.steps.some((x) => x.done && x.stop > s.stop) || !shopsAt(f, s) || sum < LITTLE * plan * l.price || sum <= autoLoad(l.amount, [1]).fee || sum > DEAR * (plan - l.amount) * l.price) return [];
    const got = Math.min(plan, l.amount + roundTo(sum / l.price, f, l));
    const { follow: was, way } = book.get();
    const marked = ctx.api.shelf(f.id);
    let aboard = null;
    canUndo(() => { aboard?.(); book.setFollow(was); book.setWay(way); empty(f.id, marked); });
    if (got > l.amount) aboard = ctx.hold?.ticked([{ kind: 'buy', id: l.id, scu: got - l.amount, sum, key: `${f.id}|more ${got}`, place: { place: f.stops[s.stop].place, system: f.stops[s.stop].system } }], true, sum);
    book.once(() => note({ ...f, way: { ...f.way, amounts: { ...f.way.amounts, [l.id]: got }, plan: got < plan ? plan : null } }, waits?.kind === 'path' ? null : waits));
    if (got >= plan) empty(f.id, false);
    return [{ id: null, title: s.title, says: got < plan ? SAYS(got, plan, l) : `You have all ${plan} SCU of ${l.name} now.` }];
  }
  /**
   * What a change of the money has to do with the run they follow, for the summary of the session: { run, since, whole, cost }, or null when it was about something else. It asks before spent() ticks anything.
   * They stand where the cargo is bought or sold, and the sum fits. `whole`: what all of it costs or brings by the reports. `cost`, for a sale: what it cost by the reports, null as long as nobody ticked that it was bought.
   */
  function deal(change) {
    const [now] = inHand();
    const late = sold && Math.abs(ctx.now() - sold.at) < LATE ? sold.f : null;
    const f = now?.kind === 'run' && !(late && change > 0 && now.way.loop && !now.way.done.length) ? now : late; // in a loop the next flight is on already when the money comes
    const of = (kind) => f?.steps.find((x) => x.kind === kind);
    const s = of(change < 0 ? 'buy' : 'sell');
    const [l] = s?.lines ?? [];
    if (!l?.cargo || !shopsAt(f, s)) return null;
    const whole = change < 0 ? (f.way.plan ?? l.amount) * l.price : l.sum;
    const sum = Math.abs(change);
    if (sum < LITTLE * whole || sum > DEAR * whole || (change < 0 && s.done && sum <= autoLoad(l.amount, [1]).fee)) return null;
    const bought = of('buy');
    return { run: f.id, since: f.way.since ?? null, whole, cost: change > 0 && bought?.done ? sumOf(bought.lines) : null };
  }
  /** The run that was ticked off last, { run, since }. Its money may still come for a moment, so it is told after that, or `soon`: when nothing can come any more. */
  const done = (soon) => (sold && (soon || Math.abs(ctx.now() - sold.at) >= LATE) ? { run: sold.f.id, since: sold.f.way.since ?? null } : null);
  const empty = (run, on) => ctx.api.shelf?.(run, on);
  /** In whole boxes, one at least. */
  function roundTo(scu, f, l) {
    const step = ctx.api.run?.(f.id, { amount: l.amount, bought: true })?.step ?? 1;
    return Math.max(step, Math.round(scu / step) * step);
  }
  let told = '[null,null]'; // what was said last, as text
  /** Whoever shows the step hears of each change, wherever it was made: on a page, by a key, or by the game. */
  function tell() {
    const f = followed();
    const text = JSON.stringify([lending, f, tracked(), ctx.cards?.card()], (key, x) => (['since', 'from'].includes(key) ? undefined : x)); // where a way began is no news on any page
    if (text === told) return;
    told = text;
    ctx.emit('followed', f);
  }
  for (const event of ['book', 'settings', 'data']) ctx.on(event, tell); // where they are and how much their ship takes are settings
  /** Writes down how far the game has brought the job they follow, so that it stays there when the line is cut. */
  function keepPassed() {
    const { follow: f, way } = book.get();
    const [now] = f?.kind === 'job' ? inHand() : [];
    const done = now?.tracked ? now.steps.filter((s) => s.done).map((s) => s.key) : [];
    if (done.length > (way?.done?.length ?? 0)) book.setWay({ kind: 'job', stops: [], amounts: null, run: null, ...way, done });
  }
  let asks = ''; // what the game asked for last in the job it tracks
  ctx.on('game', ({ now }) => {
    const f = book.get().follow;
    const j = now?.job;
    if (now && gave !== null && (j ? j.id ?? j.title : null) !== gave) gave = null;
    const is = JSON.stringify([f?.kind === 'job' ? f.id : null, j?.id ?? null, j?.title ?? null, j?.step ?? null, j?.done ?? null, ...(j || f ? [now?.place?.path ?? null, !!now?.ship?.pilot, (f && ctx.game.landed()) ?? null] : [])]);
    if (is === asks) return;
    asks = is;
    keepPassed();
    if (now) join(nowTracked());
    tell();
  });

  // --- What Home says first ---
  let away = new Set(); // trouble that was put away with "Not now", by its key
  /**
   * The first thing worth saying now, with its facts. `rest` names what is true too, and `more` has it with its facts, so that nothing has to be asked twice.
   * Trouble has a `key`. Handed back as `away`, one or several, it is not said again until it happens once more or gets worse. With `all` it is said all the same, as Help does.
   */
  function first(o) {
    const game = ctx.api.game();
    away = settle(new Set([...away, ...[options(o).away].flat().filter((key) => typeof key === 'string')]), game);
    const hand = followed();
    const { ship, money } = ctx.coach.player();
    return firstOf({
      now: ctx.now(), game, player: { ship, money, crime: book.get().crime }, timers: ctx.api.timers(), guide: ctx.coach.step(), followed: hand?.kind === 'path' ? null : hand,
      best: () => ctx.api.runs().best, job: () => bestJobs().rows[0] ?? null, earn: () => { const { rows, answer } = ctx.api.coachWays(); return rows.find((r) => r.id === answer) ?? null; },
      spell: ctx.m.spell, ...(options(o).all !== true && { away }),
    });
  }

  ctx.next = {
    passed, see, spent, deal, done, isAt,
    /** An order was started at a refinery, or a new one was seen on its list. On a round of mining that is the step they are at. If it was `begun` just now, the hold was full, too. */
    refining(begun) {
      for (const key of begun ? ['fill', 'refine'] : ['refine']) { const hand = inHand(); if (hand[0]?.kind === 'dig' && hand[0].step.key === key) pass(hand, hand[0].step); }
    },
    /** The waypoints of the step that is next, for the card. */
    points: pointsNow, canBack: () => !!backTo(), goalOf,
    /** Where the player is on the way of a goal, { step, n }: `n` of its waypoints are behind them. Null at its end. */
    whereIn(g, wayId) { if (!g) return { step: '1', n: 0 }; const s = stepAt(g.id, g.steps); if (!s) return null; const spot = book.get().spots[g.id]; const { length } = pointsOf(routeOf(g.id, wayId), s.id, g.steps.indexOf(s) + 1); return { step: s.id, n: spot?.step === s.id ? Math.max(0, Math.min(spot.n, length - 1)) : 0 }; },
    /** What is followed, with its note and all that its steps have. */
    hand: () => inHand()[0] ?? null,
    /** How many jobs ask for this one and can be reached, and how many are open as soon as it is done, kept with the checks. */
    asked(uuid) { const legalOnly = legal(); return keep(`asked|${uuid}|${legalOnly}`, () => { const { asks, now } = ctx.you.askedBy(uuid, { legalOnly }); return { asks, now }; }); },
    /** Another notebook is in use now, or something was deleted out of it. What was stopped or ticked before must not come back into it. */
    forget() { ctx.hold?.forget(); stopped = null; undos.length = 0; over = null; taken.clear(); purses.clear(); sold = null; away = new Set(); },
    /** A function that tells for one job after the other what an hour of it brings from where the player is, and the way to it: { perHour, start, own, way }. */
    hours: () => { const where = whereabouts(); return (m) => { const { rank, ...hour } = hourOf(m, where); return hour; }; },
  };
  return { api: { first, followed, tracked, lent, follow, unfollow, stepDone, stepBack, beAt, backTo: (o) => { const to = backTo(typeof options(o).goal === 'string' ? options(o).goal : null); return to && { title: to.title }; }, bestJobs, openers, unknowns, events, setEvent, nextRanks, opens }, hover: {} };
};
