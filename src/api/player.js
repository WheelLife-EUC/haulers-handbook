'use strict';
const { isDeepStrictEqual } = require('node:util');
const { findRoutes } = require('../data/trade');
const { goalFrom, standOf, hangarClock, nextHangarWindows, hangarSync } = require('../data/goals');
const { BUILT_IN } = require('../data/goals-builtin');
const { findsOf } = require('../data/inside');
const { titleFor, missionTips, rankJobs } = require('../data/missions');
const { repPlan } = require('../data/rep');
const { amount } = require('../data/worth');
const { options, canBuy, canSell } = require('./shape');
const { DAYS } = require('./timers');

const GETS = new Set(['rank', 'rival', 'first', 'crime', 'cost', 'event', 'prison']); // what has to be true before the job can be taken

module.exports = (ctx) => {
  const { book, settings } = ctx;

  function routes(o) {
    const s = settings.get();
    const { scu: hold, budget: money, system = s.system, start = null, allowIllegal = !s.legalOnly, onPads = false, by = 'profit', limit = 50 } = options(o);
    const [scu, budget] = [amount(hold) ?? s.scu, amount(money) ?? s.budget];
    const { box = null } = ctx.m.catalog.byId.get(s.shipId) ?? {};
    const lands = (x) => ctx.shop.lands(x, s.shipId);
    const rows = findRoutes(ctx.m.catalog, { scu, budget, box, system: system || null, start: start || null, allowIllegal: !!allowIllegal, trip: ctx.travel.flight, lands: onPads ? lands : undefined, by, limit });
    const loads = new Set((ctx.m.raw.uexTerminals ?? []).filter((t) => t.is_auto_load).map((t) => t.id)); // where players saw the automatic loading
    return { rows: rows.map((r) => ({ ...r, byHand: ['from', 'to'].filter((end) => !loads.has(r[end].terminalId)), tight: ['from', 'to'].filter((end) => !lands(r[end])) })), scu, budget, pace: ctx.travel.pace() };
  }
  /** Every place that sells cargo, and the planets and moons they are on: where a trip can start. With `any` it is every place that trades in something: where a player can be. */
  function starts(o) {
    const { any = false } = options(o);
    const offers = (e) => (any ? [...e.buy, ...e.sell].filter((x) => x.place && !x.old) : e.kind === 'commodity' ? e.buy.filter(canBuy) : []);
    const all = new Map();
    const add = (name, system, around) => { if (name && !all.has(name)) all.set(name, { name, system, around }); };
    for (const { place, system } of ctx.m.catalog.list.flatMap(offers)) { add(place, system, false); add(place.split(', ').at(-1), system, true); }
    return [...all.values()].sort((a, b) => a.system.localeCompare(b.system) || b.around - a.around || a.name.localeCompare(b.name));
  }
  /** What is set under Trade counts elsewhere too: the ship as the one they fly, with its hold unless an amount comes along. An empty name: no ship. */
  function setSettings(patch) {
    const given = options(patch);
    const was = settings.get().shipId;
    const hold = typeof given.shipId === 'string' && given.shipId !== was ? ctx.coach.withShip(given.shipId) : {};
    const next = settings.set({ ...hold, ...given });
    if (given.budget !== undefined) ctx.you.typed.budget();
    if (given.scu !== undefined) try { book.setTold({ scu: null }); } catch { /* no screen shows this mark, and it is saved with whatever comes next */ }
    if (next.shipId !== was || (given.shipId === '' && book.get().coach.shipId)) { book.once(() => ctx.coach.noteShip(next.shipId || null, given.scu === undefined ? hold.scu : undefined)); ctx.emit('book', null); }
    ctx.emit('settings', next);
    return next;
  }
  const cargoShips = () => ctx.m.catalog.list.filter((e) => e.kind === 'ship' && (e.cargo ?? 0) > 0).map((e) => ({ id: e.id, name: e.name, cargo: e.cargo })).sort((a, b) => a.name.localeCompare(b.name));

  // --- The Executive Hangar ---
  /** Its clock, null until somebody matched the lights once. `start` is the moment it counts from. */
  function hangar() {
    const [start, now] = [book.get().hangar, ctx.now()];
    const clock = hangarClock(start, now);
    return clock && { start, clock: { ...clock, changesAt: now + clock.changesIn }, next: nextHangarWindows(start, now, 5) };
  }
  /** How long one waits for a light, read off the clock itself: `charge` while the hangar is shut, `drain` while it is open, `dark` until all turn red again. */
  function hangarBeat() {
    const { red: lights, opensAt, closesAt } = hangarClock(0, 0);
    const [one, two] = nextHangarWindows(0, 0, 2);
    return { charge: opensAt / lights, drain: (closesAt - opensAt) / lights, dark: two.from - one.to - opensAt };
  }
  /** What the player saw the lights do. 'forget' clears the clock, and 'at' with the `start` it had sets it back. */
  function hangarSeen(event, seen) {
    const now = ctx.now();
    const start = event === 'at' ? (Number.isFinite(seen) && Math.round(seen) > 0 && seen <= now ? seen : null) : hangarSync(event, seen, now);
    if (start != null || event === 'forget') book.setHangar(start);
    return hangar();
  }

  // --- Goals. A step that asks for a rank follows the player's standing ---
  /** Where a rank starts today, and what the player has on its ladder. */
  function ladder({ id = null, who = null, name }) {
    const t = ctx.m.tracks.find((x) => (id ? x.id === id : x.faction === who && x.ranks.some((r) => r.name === name)));
    const r = t?.ranks.find((x) => x.name === name);
    return r ? { id: t.id, need: r.min, have: ctx.you.standing(t.id) } : null;
  }
  /** Where one of them stands. The built-in ones keep their ticks in the notebook. */
  function standing(g) {
    const { ticks, started, touched } = book.get();
    const steps = g.steps.map((s) => { const finds = findsOf(g.id, s.id); return finds.length ? { ...s, finds } : s; });
    return standOf({ ...g, steps }, { ticks: BUILT_IN.includes(g) ? ticks[g.id] ?? [] : null, ladder, started: started[g.id], touched: touched[g.id] });
  }
  const kitOf = ({ kit = [], pack }) => (pack ? ctx.coach.pack(pack).map(({ name, count, must }) => ({ ...ctx.thing(name, count), count, must })) : kit.map((name) => ctx.thing(name)));
  function goals() {
    return { builtIn: BUILT_IN.map((g) => ({ ...standing(g), pack: g.pack ?? null, kit: kitOf(g) })), own: book.get().goals.map(standing), hangar: hangar() };
  }
  const goalBy = (id) => [...BUILT_IN, ...book.get().goals].find((g) => g.id === id);
  /** Saying that a rank is reached, or how much of it there is, tells the whole helper. `have` works it out from what the ladder says. */
  function noted(goalId, stepId, have) {
    const s = goalBy(goalId)?.steps.find((x) => x.id === stepId);
    const l = s?.rank && !s.more ? ladder(s.rank) : null;
    if (l) ctx.you.typed.setRep(l.id, have(l));
  }
  const reached = (l) => Math.max(l.have ?? 0, l.need);
  /** Something happened in a goal, so it is the one they had in hand last. */
  const touching = (goalId, change) => book.once(() => { const now = change(); return goalBy(goalId) ? book.touch(goalId, ctx.now()) : now; });
  const tick = (goalId, stepId, on) => touching(goalId, () => { if (on) noted(goalId, stepId, reached); return book.tick(goalId, stepId, on); });
  const check = (goalId, stepId, on) => touching(goalId, () => { if (on) noted(goalId, stepId, reached); return book.check(goalId, stepId, on); });
  /** Null: none of it. What can't be read is nothing that somebody said, so it changes nothing. */
  function count(goalId, stepId, have) {
    const n = have == null ? 0 : amount(have);
    return n == null ? book.get() : touching(goalId, () => { noted(goalId, stepId, () => n); return book.count(goalId, stepId, n); });
  }
  function addGoal(made) { const g = book.addGoal(options(made)); book.touch(g.id, ctx.now()); return g; }
  /** Takes a goal in hand, or puts it back among the others with its ticks. One of their own is always in hand and only comes to the front. */
  function startGoal(id, on) {
    const mine = !BUILT_IN.some((g) => g.id === id);
    if (goalBy(id) && (on || !mine)) book.once(() => { book.setStarted(id, on ? ctx.now() : 0); if (mine) book.setStarted(id, null); });
    return goals();
  }

  /** Goals in hand: your own, plus any built-in one you have started. The one that something happened in last comes first. */
  function inProgress() {
    const { own, builtIn } = goals();
    const brief = (mine) => (g) => ({ id: g.id, title: g.title, done: g.steps.filter((s) => s.done).length, total: g.steps.length, next: g.next, own: mine, touched: g.touched });
    return [...own.map(brief(true)), ...builtIn.filter((g) => g.begun).map(brief(false))].filter((g) => g.done < g.total || !g.total).sort((a, b) => (b.touched ?? 0) - (a.touched ?? 0));
  }

  // --- What they watch ---
  const NEWS = { sold: 'shop', made: 'job', bought: 'buyer' };
  /** Has a shop got it, does a job give its blueprint, and does somebody buy it? */
  const knownOf = (e) => ({ sold: [...e.buy, ...e.rent].some(canBuy), made: ctx.m.catalog.blueprints.get(e.blueprintId)?.missionCount > 0, bought: e.sell.some(canSell) });
  /** Watches a thing or stops it. Asked for one that is watched already, what is new about it counts as seen. */
  function pin(id, on) {
    const e = ctx.m.catalog.byId.get(id);
    return book.pin(id, on, e ? { at: ctx.now(), ...knownOf(e) } : null);
  }
  /** What was not so when they began to watch it. */
  function sinceOf(e) {
    const was = book.get().watched[e.id];
    const is = was && knownOf(e);
    return (is && NEWS[Object.keys(NEWS).find((x) => is[x] && was[x] === false)]) ?? null;
  }

  /** What the newest patch brought, as long as the wiki hasn't caught up with it. */
  function news() {
    const { update, trades, areas, catalog } = ctx.m;
    if (!update?.newer) return null;
    const brief = (e) => ({ id: e.id, name: e.name });
    const count = (jobs) => rankJobs(jobs, { by: 'name', limit: 0 }).total; // as the list behind the link counts them: copies of a job are one
    const steps = Object.entries(update.ranks).map(([was, now]) => Math.sign(now.min - was.split('|').at(-1)));
    const [wikelo = [], ships = []] = [true, false].map((his) => catalog.list.filter((e) => e.kind === 'ship' && e.isNew && /wikelo/i.test(e.name) === his));
    return {
      patch: update.patch, jobs: count(catalog.missions.filter((m) => m.isNew)), blueprints: update.newBlueprints.filter((b) => b.isNew).length, trades: trades.filter((t) => t.isNew).length,
      ships: ships.map(brief), versions: wikelo.length, areas: areas.filter((a) => a.isNew).map(brief), ranks: { less: steps.filter((x) => x < 0).length, more: steps.filter((x) => x > 0).length }, off: count(catalog.off),
    };
  }

  function home() {
    const { catalog, savedAt } = ctx.m;
    const best = routes({ limit: 25 });
    return {
      versions: catalog.versions, news: news(), trouble: book.trouble, coach: ctx.coach?.summary() ?? null, routes: best.rows, pace: best.pace, goals: inProgress(), hangar: hangar(), notes: book.get().notes,
      pins: book.get().pins.map((id) => catalog.byId.get(id)).filter(Boolean).map((e) => ({ ...ctx.hit(e), since: sinceOf(e) })),
      ages: { cargo: savedAt.uexCommodityPrices, items: savedAt.uexItemPrices, wiki: savedAt.wikiMissions },
      counts: { items: catalog.list.length, blueprints: ctx.m.blueprints.length, missions: catalog.missions.length },
    };
  }

  /** What stands on screen as a checklist, null when there is no such thing. */
  function draft(kind, id) {
    const { catalog, missions, trades, tracks } = ctx.m;
    const from = {
      blueprint: () => catalog.blueprints.get(id), wikelo: () => trades.find((t) => t.uuid === id), entry: () => { const x = ctx.entry(id); return x && { ...x, offer: ctx.hit(catalog.byId.get(id)).buy }; },
      mission: () => { const m = missions.get(id); return m && { uuid: m.uuid, title: titleFor(m), faction: m.faction, giver: m.giver, first: ctx.you.check(m).checks.filter((c) => (c.state === 'no' || c.state === 'ask') && GETS.has(c.kind)).map((c) => c.text), tips: missionTips(m).filter((t) => t.from === 'briefing').map((t) => t.text) }; },
      rank: () => { const t = tracks.find((x) => x.id === id); const p = t && repPlan(t, catalog.missions, { rep: ctx.you.standing(id) ?? 0, look: ctx.you.looker() }); return p?.next ? { ...p, id, faction: t.faction, label: t.label } : null; },
    };
    const thing = Object.hasOwn(from, kind) ? from[kind]() : null;
    return thing ? goalFrom(kind, thing) : null;
  }
  /** The goal that was made from it already, until it is done. It has to be for the same end and count the same things: after a rank comes the next one, and after a patch a trade can ask for something else. */
  function madeFrom(kind, id, made = draft(kind, id)) {
    const counts = (g) => made.steps.every((s) => !s.need || s.rank || g.steps.some((x) => x.text === s.text && x.need === s.need));
    return made && (book.get().goals.find((g) => g.title === made.title && isDeepStrictEqual(g.from, made.from) && counts(g) && standing(g).next) ?? null);
  }
  /** Takes what stands on screen as a goal. One that is there already comes to the front. */
  function addGoalFrom(kind, id) {
    const made = draft(kind, id);
    const there = madeFrom(kind, id, made);
    if (there) book.touch(there.id, ctx.now());
    return there ?? (made && addGoal(made));
  }

  Object.assign(ctx, { goals, addGoal, madeFrom });
  /** One goal by its id, or null. */
  ctx.goal = (id) => { const g = goalBy(id); return g ? standing(g) : null; };
  /** A step of a goal, their own or a built-in one. Whoever calls this tells the others. */
  ctx.tickOff = (goalId, stepId, on) => (BUILT_IN.some((g) => g.id === goalId) ? tick : check)(goalId, stepId, on);
  const changed = (result) => { ctx.emit('book', null); return result; };
  const saving = (fn) => (...args) => changed(fn(...args));
  return {
    api: {
      boot: () => ({ settings: settings.get(), versions: ctx.m.catalog.versions, systems: [...new Set(ctx.m.areas.map((a) => a.system))].sort((a, b) => b.localeCompare(a)), hasData: ctx.m.catalog.list.length > 0, timerDays: DAYS }),
      home, routes, starts, cargoShips, goals, hangar, hangarBeat, addGoalFrom: saving(addGoalFrom),
      tick: saving(tick), startGoal: saving(startGoal), addGoal: saving(addGoal), removeGoal: saving(book.removeGoal), addStep: saving((id, text, was) => touching(id, () => book.addStep(id, text, was))), removeStep: saving((id, stepId) => touching(id, () => book.removeStep(id, stepId))),
      check: saving(check), count: saving(count), setOwned: saving(book.setOwned), pin: saving(pin), setRep: saving((id, value) => ctx.you.typed.setRep(id, value)), setNotes: saving(book.setNotes),
      hangarSeen: saving(hangarSeen), undoRep: saving((id) => ctx.you.typed.undoRep(id)),
      settings: () => settings.get(), setSettings,
      sources: ctx.sources, refresh: (o) => ctx.refresh(options(o)),
    },
  };
};
