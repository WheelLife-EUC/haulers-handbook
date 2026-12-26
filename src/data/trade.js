'use strict';
const { R, DAY, EMPTY, FULL, amount, counted, tie, hot, usual } = require('./worth');

/** An amount of something that there has to be: above zero, or null. */
const above = (x) => amount(x) || null;

function bestSells(entry, { system = null } = {}) {
  return entry.sell.filter((o) => !system || o.system === system);
}

/** The box sizes that both ends deal in and the ship can take, smallest first. Null when the seller's are not known. */
function boxesFor(from, to, largest) {
  if (!from.boxes?.length) return null;
  return from.boxes.filter((n) => n <= largest && (!to.boxes?.length || to.boxes.includes(n)));
}
/** The most cargo that whole boxes make of this much room: as many of the smallest as fit, or fewer with one or two larger ones among them. */
function wholeBoxes(room, [small, ...larger]) {
  if (!small) return 0;
  const filled = (first) => first + Math.floor((room - first) / small) * small;
  return Math.max(filled(0), ...larger.flatMap((n) => [n, 2 * n]).filter((n) => n % small && n <= room).map(filled));
}

/**
 * How much of a cargo goes along: the least of the space on board, the money, what is on the shelf and the room at the other end, in whole boxes.
 * `limit` is the one that keeps it from being more. What nobody reported limits nothing.
 */
function loadFor(from, to, { scu, money, box = null }) {
  const by = { space: scu, money: money / from.price, stock: from.stock ?? Infinity, room: to.demand ?? Infinity };
  const most = Math.min(...Object.values(by));
  const boxes = boxesFor(from, to, box ?? Infinity);
  return { scu: boxes ? wholeBoxes(Math.floor(most), boxes) : Math.floor(most), boxes, limit: Object.keys(by).find((what) => by[what] === most) };
}

// The game's automatic loading, from its own files (cargo.json and shops.json, the same in 4.10 and 5.0): two minutes and 150 aUEC, and then so many seconds and aUEC for a box of each size. Unloading takes as long.
const BASE = [120, 150];
const BOX = { 1: [2, 30], 2: [3, 55], 4: [5, 100], 8: [8, 190], 16: [12, 360], 24: [15, 495], 32: [18, 680] };
const SIZES = Object.keys(BOX).map(Number);
/** A load as boxes, the largest first: [[size, how many], ...]. Null when these sizes can't make it up. */
function packed(load, [size, ...smaller]) {
  if (!load) return [];
  if (!size) return null;
  const most = Math.floor(load / size);
  for (let n = most; n >= Math.max(0, most - 2); n--) { const rest = packed(load - n * size, smaller); if (rest) return n ? [[size, n], ...rest] : rest; }
  return null;
}
/** How many boxes that is at least, or null when their sizes are not known. */
const howMany = (scu, boxes) => (boxes?.length ? packed(scu, [...boxes].sort((a, b) => b - a))?.reduce((n, [, times]) => n + times, 0) ?? null : null);
/** What automatic loading takes for this much cargo at one end, in boxes as large as they come there and fit in the ship. */
function autoLoad(scu, boxes = null, largest = null) {
  const sizes = (boxes ?? SIZES).filter((n) => BOX[n] && n <= (largest ?? Infinity)).sort((a, b) => b - a);
  const [seconds, fee] = [0, 1].map((i) => (packed(scu, sizes) ?? [[1, scu]]).reduce((sum, [size, n]) => sum + n * BOX[size][i], BASE[i]));
  return { seconds, fee };
}

const most = (key) => (a, b) => (b[key] ?? -1) - (a[key] ?? -1) || b.profit - a.profit;
/**
 * Buy here, sell there, for the space and money you have. `box` is the largest box the ship takes, `start` a place or the planet or moon around it.
 * `trip(from, to)` gives the flight between two offers. With `by: 'hour'` the best trips are those that bring the most for the flight and the loading at both ends.
 */
function findRoutes(catalog, { scu = 0, budget = 0, box = null, system = null, start = null, allowIllegal = false, trip = null, lands = () => true, by = 'profit', limit = 50 } = {}) {
  if (!(scu > 0) || !(budget > 0)) return [];
  const routes = [];
  for (const e of catalog.list) {
    if (e.kind !== 'commodity' || (e.illegal && !allowIllegal)) continue;
    const buys = e.buy.filter((o) => !o.old && o.stockCode !== EMPTY && (!system || o.system === system) && (!start || o.place === start || o.place.endsWith(`, ${start}`)) && lands(o));
    const sells = e.sell.filter((o) => !o.old && o.stockCode !== FULL && (!system || o.system === system) && lands(o));
    for (const from of buys) {
      for (const to of sells) {
        const each = to.price - from.price;
        if (each <= 0) continue;
        const { scu: load, boxes } = loadFor(from, to, { scu, money: budget, box });
        if (load < 1) continue;
        const dates = [from.updatedAt, to.updatedAt];
        routes.push({
          entryId: e.id, commodity: e.name, illegal: e.illegal, from, to, scu: load, cost: load * from.price, profit: load * each,
          marginPct: (each / from.price) * 100, oldest: dates.includes(null) ? null : Math.min(...dates),
          boxes, stockKnown: from.stock != null, demandKnown: to.demand != null,
        });
      }
    }
  }
  const timed = (r) => {
    const flight = trip?.(r.from, r.to) ?? null;
    const loading = autoLoad(r.scu, r.boxes, box);
    return { ...r, flight, loading, hourly: flight?.seconds == null ? null : (r.profit * 3600) / (flight.seconds + 2 * loading.seconds) };
  };
  return by === 'hour' ? routes.map(timed).sort(most('hourly')).slice(0, limit) : routes.sort(most('profit')).slice(0, limit).map(timed);
}

// --- One run for each cargo, instead of all the thousands of ways ---

const ENDS = ['from', 'to'];
/** Several flights as one. A way nobody knows counts as it does for a single shop. */
const asOne = (flights) => ({ seconds: flights.reduce((n, f) => n + (f?.seconds ?? R.LOST.minutes * 60), 0), jumps: flights.reduce((n, f) => n + (f ? f.jumps ?? 0 : R.LOST.jumps), 0) });
/**
 * The ways to earn something with one cargo, by the reports that count. Without flights: those would take too long for all of them. `from` and `to` say which shops may be
 * the ends. `lands` says where the ship finds a pad, `tight` names the ends where it does not.
 */
function waysOf(e, { now, scu, money, box = null, lands = () => true, from = () => true, to = () => true }) {
  if (!(scu > 0) || !(money > 0)) return [];
  const pairs = (offers) => {
    const ends = counted(e.sell.filter(offers), { now }).filter(to);
    return !ends.length ? [] : counted(e.buy.filter(offers), { side: 'buy', now }).filter(from).flatMap((start) => ends.flatMap((end) => {
      const load = end.price > start.price ? loadFor(start, end, { scu, money, box }) : null;
      return load?.scu >= 1 ? [{ id: e.id, name: e.name, illegal: !!e.illegal, from: start, to: end, ...load, cost: load.scu * start.price, profit: load.scu * (end.price - start.price), oldest: Math.min(start.updatedAt, end.updatedAt), tight: [] }] : [];
    }));
  };
  if ([...e.buy, ...e.sell].every(lands)) return pairs(() => true);
  const small = pairs(() => true).map((w) => ({ ...w, tight: ENDS.filter((end) => !lands(w[end])) })).filter((w) => w.tight.length);
  return [...pairs(lands), ...small]; // a report from a place with too small pads makes none of the others step back
}

/** In what order two runs with the same profit come. `trip` gives the seconds and jumps of both flights, to the shop and on from there. */
function easier({ now, trip }) {
  const order = tie(now);
  const effort = (w) => ({ place: (hot(w.from) ? w.from : w.to).place, flight: trip(w), updatedAt: w.oldest });
  return (a, b) => order(effort(a), effort(b));
}
/** Which of two runs comes first: the one that brings more, then the easier one. With `hour`, which says what a run brings in an hour or null, those with a known time come before all others. */
function better({ hour = () => null, ...o }) {
  const easy = easier(o);
  return (a, b) => (hour(b) ?? 0) - (hour(a) ?? 0) || b.profit - a.profit || easy(a, b);
}
/** The way that brings the most, or null. One to a place with too small pads only when there is no other. */
function topWay(ways, o) {
  const fits = ways.filter((w) => !w.tight.length);
  const first = better(o);
  return (fits.length ? fits : ways).reduce((top, w) => (top && first(top, w) <= 0 ? top : w), null);
}

const NEARLY = 0.8; // of the money. Cargo is not insured
const SHARE = 0.6; // of what is there, or of the room: somebody else may be quicker
const [LATE, TOO_LATE] = [3, 7]; // days since a report
const MANY = 4; // boxes to move by hand
/**
 * What speaks against a run, the weightiest first, each with what its sentence needs. `run` has `byHand` (the ends without automatic loading), `boxCount` and `tunnel`, and `bought` when its load lies in the hold: then the shelf is no matter any more.
 * `safe(offer)` says whether a safe zone was reported there, `fine(offer, run)` what the cargo costs there when it is found, and `noJump` that the ship can't use a jump tunnel.
 */
function thinkTwice(run, { now, money, safe, fine, noJump }) {
  const { from, to, scu, cost, byHand, boxCount, bought = false } = run;
  const ends = (test) => ENDS.filter((end) => test(run[end]));
  const banned = ENDS.map((end) => [end, fine(run[end], run)]).filter(([, f]) => f);
  const unsafe = ends((o) => !safe(o));
  const before = usual(to);
  const days = (now - run.oldest) / DAY;
  const unknown = ends((o) => !(bought && o === from) && o[o === from ? 'stock' : 'demand'] == null && !o.stockCode);
  return [
    banned.length && { kind: 'banned', ends: banned.map(([end]) => end), fine: Math.max(...banned.map(([, f]) => f.fine ?? 0)) || null, lands: [...new Set(banned.map(([, f]) => f.land))] },
    run.tight.length && { kind: 'pads', ends: run.tight },
    cost >= NEARLY * money && { kind: 'money', share: cost / money },
    unsafe.length && { kind: 'unsafe', ends: unsafe },
    before?.way === 'high' && { kind: 'high', usual: before.usual, profit: Math.round(scu * (before.usual - from.price)) },
    !bought && from.stock != null && scu > SHARE * from.stock && { kind: 'stock', scu, stock: from.stock },
    days > LATE && { kind: 'age', days: Math.floor(days), red: days >= TOO_LATE },
    byHand.length && boxCount > MANY && { kind: 'byHand', boxes: boxCount, ends: byHand },
    to.demand != null && scu > SHARE * to.demand && { kind: 'room', scu, room: to.demand },
    noJump && run.tunnel && { kind: 'jump' },
    unknown.length && { kind: 'unknown', ends: unknown },
  ].filter(Boolean);
}

module.exports = { ENDS, NEARLY, SIZES, above, bestSells, findRoutes, autoLoad, wholeBoxes, loadFor, howMany, asOne, waysOf, better, topWay, thinkTwice };
