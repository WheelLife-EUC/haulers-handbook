'use strict';
// Hauling jobs for the pages of a trade run and a trade loop: what goes the same way, what it pays, and what its boxes cost of the trade goods. How a job is placed and how well it fits stands in data/along.js.
const { isErrand, createReader, seatOf, alongJobs } = require('../data/along');
const { titleFor, nameOf, marksOf } = require('../data/missions');
const { planetsOf } = require('../data/places');
const { fitOf } = require('../data/jobs');
const { taskOf } = require('../data/first');
const { options } = require('./shape');

module.exports = (ctx) => {
  let made = { of: null };
  /** What the lists say of the jobs and places, read once for each state of them. */
  function data() {
    const { m } = ctx;
    if (made.of?.places === m.places && made.of.catalog === m.catalog) return made;
    const reader = createReader(m.places); const orbit = planetsOf(m.places, (m.raw.gameMap?.places ?? []).filter((p) => p.body));
    const kin = Map.groupBy((m.raw.copied ?? []).filter((x) => isErrand(x) && x.released && !/TEMPLATE/.test(x.debug ?? '')), nameOf);
    const jobs = m.catalog.missions.filter(isErrand); const seats = new Map(jobs.map((x) => [x.uuid, seatOf(x, reader, kin.get(nameOf(x)))]));
    return (made = { of: { places: m.places, catalog: m.catalog }, jobs, seat: (x) => seats.get(x.uuid), planetOf: (p) => orbit(p).planet });
  }
  const stop = (o) => { const place = ctx.shop.place(o); return { place, system: o.system, planet: place && data().planetOf(place), short: ctx.shop.short(o.place || o.shop) }; };

  /** The job the game tracks, when its step wants goods at a stop of the route or takes them from there: { title, id, verb, left, unit, what, place, stop, last }. Null when it names no place that the lists know. */
  function tracked(stops) {
    const job = ctx.api.game().now?.job; const todo = taskOf(job?.step, ctx.m.spell); const at = todo && ctx.shop.place({ place: todo.place, system: stops[0].system });
    const n = at ? stops.findIndex((s) => s.place === at) : -1;
    return n < 0 ? null : { title: ctx.m.spell(job.title ?? ''), id: job.id ?? null, verb: todo.verb, left: todo.left, unit: todo.unit, what: todo.what, place: stops[n].short, stop: n };
  }
  function lookFor(route, loaded = false) {
    const { jobs, seat, planetOf } = data(); const checks = ctx.you.looked(); const { ship = null, did } = ctx.you.me(); const { stops } = route;
    const { rows, counts } = alongJobs(jobs, route, { seat, planetOf, look: (m) => checks.get(m.uuid), ship: (m) => fitOf(m, ship), legalOnly: ctx.shop.legalOnly(), isDone: (id) => did.has(id), loaded });
    const name = (i) => (i == null ? null : stops[i].short);
    return {
      hold: route.hold, system: [...new Set(stops.map((s) => s.system))], stops: stops.map((s) => s.short), counts, tracked: tracked(stops),
      rows: rows.map(({ m, fit, can, load, unknown, free, lost, up, net, about, rough, adds, like, versions }) => {
        const { miss = null, missRank = null } = checks.get(m.uuid) ?? {}; const { leaves, at, from, to } = seat(m); const called = ({ places }) => (at ? [at] : places).map((p) => ctx.shop.short(p.name));
        return {
          uuid: m.uuid, title: titleFor(m), from: m.faction ?? m.giver ?? null, can, miss, missRank, net, about, rough, cost: m.cost || null, minutes: m.minutes ?? null, illegal: !!m.illegal, at: m.board ?? 'mobi', fight: marksOf(m).fight,
          load, box: fitOf(m, null).box, unknownBox: unknown, free, lost, up, adds, like, versions, systems: m.systems, leaves,
          level: fit.level, begin: name(fit.begin), end: name(fit.end), takes: called(from), brings: called(to), stays: !!at, planet: fit.planet, own: fit.own, some: fit.some, last: !route.round && fit.begin === stops.length - 1,
        };
      }),
    };
  }
  const none = { hold: null, system: [], stops: [], counts: { away: 0, shut: 0, big: 0, illegal: 0 }, tracked: null, rows: [] };

  /** The jobs that go the same way as a run, by its key and with what it is counted with, as for run(). With `bought` the cargo is aboard already, so a job only fits beside it. */
  function forRun(key, o) {
    const { run, step, with: means } = ctx.api.run(key, options(o));
    if (!run || !(means.scu > 0)) return none;
    return lookFor({ stops: [run.from, run.to].map(stop), legs: [{ scu: run.scu, gain: run.to.price - run.from.price }], hold: Math.max(means.scu, run.scu), step: step ?? 1 }, run.bought);
  }
  /** The same for a trade loop. It has no beginning, so a job only has to go along with any of its flights. */
  function forLoop(key, o) {
    const { loop, with: means } = ctx.api.loop(key, options(o));
    if (!loop) return none;
    return lookFor({ stops: loop.stops.map(stop), legs: loop.legs.map((x) => ({ scu: x.scu, gain: x.to.price - x.from.price })), hold: means.scu, step: 1, round: true });
  }
  ctx.along = { forRun, forLoop };
  return { api: { alongRun: forRun, alongLoop: forLoop }, hover: {} };
};
