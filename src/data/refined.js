'use strict';
// The log of refinery orders: what came out, what it cost, how long it took, with which method and where. Nobody publishes what a refinery takes for its work, so what this player paid is the only number there is.

const KEEP = 200; // orders
const MOST = 30; // goods of one order
const round = (n) => Math.round(n * 100) / 100;
const total = (list, of) => list.reduce((n, x) => n + of(x), 0);
const isText = (v) => typeof v === 'string' && v !== '';
const above = (v) => (Number.isFinite(v) && v > 0 ? v : null);

/** One line of the notebook, or null when it makes no sense. What the terminal did not show, or nobody could read, is null, and without goods the list of them is empty. */
function read(x, now) {
  if (x === null || typeof x !== 'object' || !isText(x.key) || !(above(x.at) && x.at <= now + 60000)) return null;
  const goods = (Array.isArray(x.goods) ? x.goods : []).filter((g) => isText(g?.id) && above(g.scu)).slice(0, MOST).map(({ id, scu }) => ({ id, scu: round(scu) }));
  return { key: x.key, at: x.at, goods, cost: above(x.cost) && Math.round(x.cost), time: above(x.time) && Math.round(x.time), method: isText(x.method) ? x.method : null, place: isText(x.place) ? x.place : null };
}
const scuOf = (r) => round(total(r.goods, (g) => g.scu));
/** What a refinery took for 1 SCU that came out, over the orders where both are known. */
const feeOf = (list) => { const both = list.filter((r) => r.cost !== null && r.goods.length); return both.length ? total(both, (r) => r.cost) / total(both, scuOf) : null; };
const sums = (list) => ({ times: list.length, scu: round(total(list, scuOf)), cost: list.some((r) => r.cost !== null) ? total(list, (r) => r.cost ?? 0) : null, fee: feeOf(list), at: Math.max(...list.map((r) => r.at)) });
const by = (list, of) => [...Map.groupBy(list.filter(of), of)].map(([name, some]) => ({ name, ...sums(some) })).sort((a, b) => b.times - a.times || b.at - a.at);

/** All orders together, by refinery and by method. */
const totals = (list) => ({ ...(list.length ? sums(list) : { times: 0, scu: 0, cost: null, fee: null, at: null }), since: list.length ? Math.min(...list.map((r) => r.at)) : null, places: by(list, (r) => r.place), methods: by(list, (r) => r.method) });
/** What 1 SCU cost this player there with this method, else there at all: { fee, method, times } or null. */
function paidAt(list, place, method) {
  const there = list.filter((r) => r.place === place);
  const same = there.filter((r) => r.method === method);
  for (const [some, name] of [[same, method], [there, null]]) { const fee = feeOf(some); if (fee !== null) return { fee, method: name, times: some.filter((r) => r.cost !== null && r.goods.length).length }; }
  return null;
}

module.exports = { KEEP, read, totals, paidAt, scuOf };
