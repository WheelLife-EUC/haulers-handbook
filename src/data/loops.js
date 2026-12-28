'use strict';
// Loops of trade runs: every flight has cargo on board, and the last one ends where the first began. What counts is not the best single run but what a whole evening of laps brings.
const { above, autoLoad, loadFor } = require('./trade');

const HOURS = 3; // that long the laps are flown on paper. Shops get empty and buyers full on the way, and nobody reports how fast that comes back: so nothing comes back here
const STOP = { City: 12, other: 6 }; // minutes for landing, the way to the kiosk and take-off. An estimate, and the page says so
const MOST = 4; // stops of a loop. More of them are hard to keep in mind
const NEAR = 14; // the best flights on from one shop that are looked at
const TRIED = 700; // loops that are flown on paper, the most promising ones
const HOLDS = 0.7; // a lap counts as good as long as it brings that much of the first one
const MANY = 10; // laps are counted up to here

const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);

/** What is left on a shelf, and how much a buyer still takes. What nobody reported limits nothing. */
const keyOf = (id, terminal, side) => `${side}|${id}|${terminal}`;
/** The most one can earn on this flight with what is left, after the loading is paid: { way, load, boxes, profit, fee, seconds } or null. */
function bestOf(ways, left, { scu, money, box }) {
  let top = null;
  for (const w of ways) {
    const [stock, room] = [left?.get(keyOf(w.id, w.from.terminalId, 'buy')) ?? w.from.stock, left?.get(keyOf(w.id, w.to.terminalId, 'sell')) ?? w.to.demand];
    if (top && Math.min(scu, stock ?? scu, room ?? scu) * (w.to.price - w.from.price) <= top.profit) continue;
    const packed = (spend) => { const { scu: load, boxes } = loadFor({ ...w.from, stock }, { ...w.to, demand: room }, { scu, money: spend, box }); return load < 1 ? null : { load, boxes, ...autoLoad(load, boxes, box) }; };
    const full = packed(money);
    const got = full && full.load * w.from.price + 2 * full.fee > money ? packed(money - 2 * full.fee) : full; // the loading has to be paid as well
    if (!got) continue;
    const { load, boxes, seconds, fee } = got; // loading at one end, unloading at the other
    const profit = load * (w.to.price - w.from.price) - 2 * fee;
    if (profit > (top?.profit ?? 0)) top = { way: w, load, boxes, profit, fee: 2 * fee, seconds: 2 * seconds };
  }
  return top;
}

/** All flights that pay between two shops of one star system: legs is terminal → terminal → flight, at the shops themselves. */
function graph(ways, { scu, money, box = null, flight, stop = () => STOP.other }) {
  const means = { scu, money, box };
  const legs = new Map();
  const at = new Map();
  for (const w of ways) {
    if (w.from.system !== w.to.system || w.from.place === w.to.place) continue;
    const [a, b] = [w.from.terminalId, w.to.terminalId];
    if (!legs.has(a)) legs.set(a, new Map());
    if (!legs.get(a).has(b)) legs.get(a).set(b, []);
    legs.get(a).get(b).push(w);
    at.set(a, w.from); at.set(b, w.to);
  }
  for (const [a, all] of legs) {
    legs.set(a, new Map([...all].flatMap(([b, list]) => {
      const seconds = flight(at.get(a), at.get(b));
      const best = seconds == null ? null : bestOf(list, null, means);
      return best ? [[b, { from: a, to: b, ways: list, flight: seconds, profit: best.profit, seconds: seconds + best.seconds + (stop(at.get(a)) + stop(at.get(b))) * 30 }]] : [];
    })));
  }
  return { legs, at, stop, means };
}

/**
 * Good loops, the one that brings the most in an hour first, and of those over the same shops only the best. `ways` are the runs that pay, as waysOf() in trade.js gives them, `flight(from, to)` the seconds in quantum travel or null, `stop(offer)` the minutes at a place.
 * `start(offer)`: only loops over a shop there, and they begin at it. `tried`: so many are flown on paper, fewer where only the best one counts.
 * Each: { key, stops: [offer], legs: [{ id, name, illegal, from, to, scu, cost, profit, fee, boxes, flight, seconds }], profit, fee and seconds of the first lap, perHour over HOURS, need, laps, holds, more }. A profit has the `fee` for loading and unloading off.
 *   need   the money to begin with
 *   holds  how many laps bring at least HOLDS of the first one when no shop is filled up in between; `more`: that is as far as they were counted
 */
function findLoops(ways, { start = null, limit = 60, tried = TRIED, ...o }) {
  if (!above(o.scu) || !above(o.money)) return [];
  const { legs, at, stop, means } = graph(ways, o);
  const found = [];
  const near = new Map([...legs].map(([a, all]) => [a, [...all.values()].sort((x, y) => y.profit / y.seconds - x.profit / x.seconds).slice(0, NEAR)]));
  const go = (path) => {
    const [first, last] = [path[0].from, path.at(-1).to];
    const home = legs.get(last)?.get(first);
    if (home) { const all = [...path, home]; found.push({ all, rate: all.reduce((n, l) => n + l.profit, 0) / all.reduce((n, l) => n + l.seconds, 0) }); }
    if (path.length + 1 < MOST) for (const l of near.get(last) ?? []) if (l.to > first && !path.some((p) => p.from === l.to)) go([...path, l]);
  };
  for (const [a, all] of near) for (const l of all) if (l.to > a) go([l]); // each loop is met once, from its lowest number
  const seen = new Set();
  const flown = found.filter((f) => !start || f.all.some((l) => start(at.get(l.from)))).sort((a, b) => b.rate - a.rate).slice(0, tried).map((f) => fly(turned(f.all, at, start), at, means, stop)).filter(Boolean).sort((a, b) => b.perHour - a.perHour);
  return flown.filter((l) => { const same = l.key.split('-').sort().join('-'); return !seen.has(same) && seen.add(same); }).slice(0, limit);
}
/** The same loop, begun where the player wants or where the flight brings the most. */
function turned(all, at, start) {
  const here = start ? all.findIndex((l) => start(at.get(l.from))) : -1;
  const i = here >= 0 ? here : all.reduce((top, l, n) => (l.profit > all[top].profit ? n : top), 0);
  return [...all.slice(i), ...all.slice(0, i)];
}
/** Laps on paper: for the hour until HOURS are up, and to see how many are good up to MANY of them. */
function fly(all, at, means, stop) {
  const left = new Map();
  const profits = [];
  const fees = [];
  let [seconds, total, laps, hour, first] = [0, 0, 0, null, null];
  while (profits.length < MANY) {
    const lap = [];
    for (const l of all) {
      const got = bestOf(l.ways, left, means);
      if (!got && !first) return null; // two flights live from the same shelf, and it is not enough for both
      const took = l.flight + (stop(at.get(l.from)) + stop(at.get(l.to))) * 30 + (got?.seconds ?? 0);
      if (first && hour === null && seconds + took > HOURS * 3600) hour = (total * 3600) / seconds;
      if (got) for (const [side, end, start] of [['buy', got.way.from, got.way.from.stock], ['sell', got.way.to, got.way.to.demand]]) {
        const key = keyOf(got.way.id, end.terminalId, side); const had = left.get(key) ?? start;
        if (had != null) left.set(key, Math.max(0, had - got.load));
      }
      seconds += took; total += got?.profit ?? 0;
      lap.push({ got, flight: l.flight, took });
    }
    first ??= lap;
    profits.push(sum(lap, (x) => x.got?.profit ?? 0));
    if (hour === null) laps++;
    if (profits.at(-1) < HOLDS * profits[0] && hour !== null) break;
  }
  if (!(profits[0] > 0)) return null;
  const bad = profits.findIndex((p) => p < HOLDS * profits[0]);
  const legs = first.map(({ got: { way, load, boxes, profit, fee }, flight, took }) => ({ id: way.id, name: way.name, illegal: way.illegal, from: way.from, to: way.to, scu: load, cost: load * way.from.price, profit, fee, boxes, flight, seconds: took }));
  let [purse, need] = [0, 0]; // what the first flights bring pays for the later ones
  for (const l of legs) { need = Math.max(need, l.cost + l.fee - purse); purse += l.profit; }
  return {
    key: all.map((l) => l.from).join('-'), stops: all.map((l) => at.get(l.from)), legs, profit: profits[0], fee: sum(legs, (l) => l.fee), seconds: sum(first, (x) => x.took),
    perHour: hour ?? (total * 3600) / seconds, need, laps, holds: bad < 0 ? MANY : bad, more: bad < 0,
  };
}

/** The loop with these shops in this order, by its key, or null when a flight of it no longer pays. */
function loopOf(ways, key, o) {
  const ids = String(key).split('-').map(Number);
  const { legs, at, stop, means } = graph(ways.filter((w) => ids.includes(w.from.terminalId) && ids.includes(w.to.terminalId)), o);
  const all = ids.map((a, i) => legs.get(a)?.get(ids[(i + 1) % ids.length]) ?? null);
  return ids.length > 1 && all.every(Boolean) ? fly(all, at, means, stop) : null;
}

module.exports = { HOURS, MANY, STOP, findLoops, loopOf, bestOf };
