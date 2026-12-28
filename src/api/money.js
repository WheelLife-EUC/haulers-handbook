'use strict';
// The best money now: the rows for data/money.js out of everything that already knows what some work brings. Nothing is estimated here that no other page shows.
const { TIMES, sideBySide, ratesOf, withOwn } = require('../data/money');
const { RISKS } = require('../data/coach');
const { STOP } = require('../data/loops');
const { options } = require('./shape');

const HOUR = 3600000; // so long what takes long to work out is kept at the most, and only while nothing it stands on changes
const LOOPS = new Set(['ship-mining-rented', 'rented-salvage-ship', 'crew-mining', 'crew-salvage']); // ways that the rows of mining and salvage loops answer with today's prices, as those of trading do
const FROM = { jobs: 'files', 'worked out from prices': 'prices', 'player reports': 'reports', 'official help': 'reports' };
const same = (n) => ({ low: n, high: n });

module.exports = (ctx) => {
  /** Keeps what was worked out until one of the things it stands on is another one. */
  const keeper = () => { let was = {}; return (facts, make) => { const key = JSON.stringify([Math.floor(ctx.now() / HOUR), ctx.settings.get(), ctx.book.get().modules, facts]); if (was.m !== ctx.m || was.key !== key) was = { m: ctx.m, key, got: make() }; return was.got; }; };
  const [keepTrade, keepDigs] = [keeper(), keeper()];
  const minutesOf = (f) => (f?.here ? 0 : f?.seconds == null ? null : f.seconds / 60);
  /** The flight from where they are. */
  const wayTo = (spot, shipId, from = null) => { const f = ctx.shop.flight(spot, { shipId, ...(from && { from }) }); return { start: minutesOf(f), jumps: f?.jumps ?? 0 }; };
  const isCity = (o) => ctx.shop.place(o)?.kind === 'City';
  const risky = (system) => (system === 'Stanton' ? { risk: 2, unsafe: false } : { risk: 4, unsafe: true });
  const spot = (o) => ({ place: o.place, system: o.system, short: ctx.shop.short(o.place || o.shop) });

  // --- Trade ---
  function trading() {
    const { rows, ask, with: means } = ctx.api.loops({});
    if (ask) return { ask, rows: [] };
    const ship = means.ship?.id;
    const loops = rows.map((l) => ({
      id: `loop ${l.key}`, kind: 'loop', name: [...new Set(l.legs.map((x) => x.name))].join(', '), stops: [...l.stops, l.stops[0]].map(spot), system: l.system, hour: same(l.perHour), minutes: l.seconds / 60, profit: same(l.profit), need: l.need,
      ...wayTo(l.stops[0], ship), ...risky(l.system), can: 'yes', sure: 'prices', oldest: l.oldest, works: ['run'], begin: { kind: 'run', loop: l.key },
    }));
    const { best: gold = null } = ctx.api.runs({ id: 'commodity|gold' }) ?? {};
    return { ask: null, rows: [...loops, ...ctx.api.allRuns({}).rows.flatMap((r) => single(r, 'run', ship)), ...(gold ? single(gold, 'gold', ship) : [])] };
  }
  /** One run over and over: back with an empty hold, and landing and the kiosk at both ends, as the loops count it. */
  function single(r, kind, ship) {
    if (r.perHour == null || r.tight.length || r.warnings.some((w) => w.kind === 'banned')) return [];
    const seconds = 2 * r.flight.seconds + 2 * r.loading.seconds + 60 * [r.from, r.to].reduce((n, o) => n + (isCity(o) ? STOP.City : STOP.other), 0);
    const profit = r.profit - 2 * r.loading.fee;
    const most = Math.max(1, Math.floor(Math.min(r.from.stock ?? r.scu, r.to.demand ?? Infinity) / r.scu)); // nobody knows how fast a shop fills up again
    return profit > 0 ? [{
      id: `${kind} ${r.key}`, kind, name: r.name, stops: [spot(r.from), spot(r.to)], system: r.from.system, hour: same((profit * 3600) / seconds), minutes: seconds / 60, profit: same(profit), need: r.cost + r.loading.fee, most,
      ...wayTo(r.from, ship), ...risky(r.from.system), can: 'yes', sure: 'prices', oldest: r.oldest, works: ['run'], begin: { kind: 'run', id: r.key },
    }] : [];
  }

  // --- Mining and salvage ---
  /** The best rounds of every ship that can do it: { ship, fill, rows }, their own ship first. The same numbers as on the pages of the loops. */
  const digs = (what) => keepDigs([ctx.coach.player().shipId, ctx.book.get().digs], () => Object.fromEntries(['mining', 'salvage'].map((kind) => [kind, ctx.api.digs({ what: kind }).ships.map((ship) => { const { rows, fill } = ctx.api.digs({ what: kind, ship: ship.id }); return { ship, fill, rows }; })])))[what];
  /** Every ship that can do it, each with what its fields bring. With a ship they don't have the day's rent goes off, and the way leads over the shop that rents it out. */
  function digging(what, money, ships) {
    const least = Math.min(...digs(what).map(({ ship }) => ships.get(ship.id)?.rentPick?.price ?? Infinity)); // as long as nobody told the money, only the cheapest one is worth a word
    return digs(what).flatMap(({ ship, rows, fill }) => {
      const { rentPick: rent = null, rentShort: short = null, buyPick: buy = null, crewMin: crew = 0 } = (!ship.mine && ships.get(ship.id)) || {};
      const from = rent && { place: rent.place, system: rent.system };
      const first = rent && wayTo(from, null);
      return rows.map((r) => {
        const field = { place: r.area.place, system: r.area.system };
        const way = ship.mine ? wayTo(field, ship.id) : from ? wayTo(field, ship.id, from) : { start: null, jumps: 0 };
        return {
          id: `${what} ${r.id}`, kind: what, name: r.goods.slice(0, 2).map((g) => g.name).join(', '), field: r.area.spot, shop: spot(r.shop), system: r.area.system, hour: same(r.perHour), minutes: r.minutes, profit: same(r.profit), need: rent?.price ?? (ship.mine ? r.cost ?? 0 : null),
          start: first ? (first.start == null || way.start == null ? null : first.start + way.start) : way.start, jumps: way.jumps + (first?.jumps ?? 0), ...risky(r.area.system), ship: { id: ship.id, name: ship.name, mine: ship.mine, crew: crew > 1 ? crew : null },
          rent, buy, can: ship.mine ? 'yes' : !rent ? 'no' : money == null ? (rent.price > least ? 'no' : 'ask') : short ? 'no' : 'yes', check: !ship.mine && rent && money == null ? 'your money' : null, short: short ?? null, sure: fill.by === 'guess' ? 'guess' : 'timed', oldest: r.oldest, works: ship.mine ? [`dig|${what}`] : [], begin: { kind: 'dig', id: r.id },
        };
      });
    });
  }

  // --- Jobs and everything else ---
  /** A rough pay can be half or double, as on the pages of the ways. */
  const spread = (n, rough) => (rough ? { low: n / 2, high: n * 2 } : same(n));
  const GATHER = new Set(['Mining', 'Salvage', 'Collection', 'Crafting', 'Other']); // their time is only for bringing the goods, and nobody says how long it takes to get them
  function jobs() {
    const { rows, ask = null } = ctx.api.bestJobs({}) ?? { rows: [] };
    return { ask, rows: rows.filter((j) => j.perHour > 0 && j.minutes > 0 && !GATHER.has(j.type)).map((j) => ({
      id: `job ${j.uuid}`, kind: 'job', name: j.title, from: j.from, type: j.type, system: j.systems.length === 1 ? j.systems[0] : null, hour: spread(j.perHour, j.rough), minutes: j.minutes + (j.counted ?? 0), profit: spread(j.net, j.rough), about: !!j.about, need: j.cost || 0, start: 0, jumps: 0,
      unsafe: !j.systems.includes('Stanton'), risk: !j.systems.includes('Stanton') ? 4 : j.fight ? 3 : 2, fight: j.fight, can: j.can === 'ask' ? 'ask' : j.can === 'no' ? 'no' : 'yes', once: !!j.onceOnly, sure: j.rough ? 'guess' : 'files', oldest: null, works: [`job|${j.type ?? ''}|`], begin: { kind: 'job', id: j.uuid },
    })) };
  }
  function ways() {
    const all = ctx.api.coachWays({}).rows.filter((w) => !w.over && w.kind !== 'trading' && !LOOPS.has(w.id));
    const rows = all.filter((w) => w.hour && w.pays).map((w) => ({
      id: `way ${w.id}`, kind: `way ${w.kind}`, way: w.id, work: w.kind, name: w.name, system: null, hour: w.hour, minutes: w.minutes, profit: w.pays.per === 'round' ? { low: w.pays.low, high: w.pays.high } : null, about: w.pays.about, need: w.need.total ?? null, start: null, jumps: 0,
      unsafe: false, risk: w.risk, can: w.open ? (w.ask ? 'ask' : 'yes') : 'no', check: w.ask ?? null, lacks: w.open ? null : w.need.short ? null : w.missing[0] ?? null, short: w.need.short || null, once: !!w.once, sure: w.pays.rough ? 'guess' : FROM[w.pays.from] ?? 'guess', oldest: w.need.oldest ?? null, works: [`earn|${w.id}`], begin: { kind: 'earn', id: w.id },
    }));
    return { rows, unpaid: all.length - rows.length };
  }
  /** What is there for fun and pays too, where no way to earn stands for it already. */
  const fun = () => ctx.api.activities({}).rows.filter((a) => a.pays && !a.way && a.minutes && ['yes', 'ask', 'no'].includes(a.state)).map((a) => {
    const by = (n) => (n * 60) / a.minutes;
    return { id: `activity ${a.id}`, kind: `activity ${a.id}`, name: a.name, system: null, hour: { low: by(a.pays.low), high: by(a.pays.high) }, minutes: a.minutes, profit: { low: a.pays.low, high: a.pays.high }, about: a.pays.about, need: null, start: null, jumps: 0, unsafe: false, risk: a.risk, can: a.state, check: a.asks[0] ?? null, lacks: a.missing[0] ?? null, short: null, once: false, sure: a.pays.rough ? 'guess' : 'files', oldest: null, works: [], go: a.go, begin: a.follow };
  });

  const timeOf = (minutes) => { const wish = minutes ?? ctx.coach.player().minutes; return wish > 0 ? TIMES.findLast((t) => t <= wish) ?? TIMES[0] : TIMES.at(-1); };

  /**
   * One row for each kind of work, what brings the most in the time there is first: { rows, top, long, minutes, times, ask, unpaid, placed }.
   * `minutes` is one of `times`, else what they told Guide me. `all` also shows what they can't do now. `ask` names what the trade rows still need to know, `unpaid` counts the ways without a known pay, `placed` is whether the way to the start could be counted.
   */
  function bestMoney(o) {
    const { minutes = null, all = false } = options(o);
    const time = timeOf(Number(minutes) || null);
    const [me, ships] = [ctx.coach.player(), new Map(ctx.api.ships({}).rows.map((s) => [s.id, s]))];
    const { ask, rows } = keepTrade([ctx.shop.from(), ctx.shop.home(), me, ctx.coach.guides(), ctx.book.get().shelves], trading);
    const [work, others] = [jobs(), ways()];
    const every = withOwn([...rows, ...digging('mining', me.money, ships), ...digging('salvage', me.money, ships), ...work.rows, ...others.rows, ...fun()], ratesOf(ctx.book.get().sessions));
    const got = sideBySide(every, { minutes: time, all: !!all });
    const run = got.rows.find((r) => r.kind === 'run');
    const dress = (r) => ({ ...r, riskName: RISKS[r.risk - 1] ?? '', perHour: r.hour.low, round: r.minutes });
    return { rows: got.rows.filter((r) => r.kind !== 'gold' || r.begin.id !== run?.begin.id).map(dress), top: got.top && dress(got.top), long: got.long.filter((r) => r.kind !== 'gold').map(dress), minutes: time, times: TIMES, ask, unpaid: others.unpaid, placed: !!ctx.shop.from() };
  }
  ctx.money = { best: bestMoney, digs, keeper };
  return { api: { bestMoney }, hover: {} };
};
