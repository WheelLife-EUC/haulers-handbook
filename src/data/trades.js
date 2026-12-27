'use strict';
// The trade log: each purchase and sale of cargo that the helper noticed. What a sale brought is what came in without what those goods had cost, and it is known only where both are.

const DAY = 86400000;
const KEEP = 400; // purchases and sales
const VISIT = 15 * 60000; // a counter may take a load in parts: sales of the same goods so close together are one
const WAYS = ['buy', 'sell'];
const round = (n) => Math.round(n * 1000) / 1000;
const total = (list, of) => list.reduce((n, x) => n + of(x), 0);
/** Known only as long as each part of it is. */
const all = (list, of) => (list.some((x) => of(x) == null) ? null : total(list, of));

const isText = (v) => typeof v === 'string' && v !== '';
/** One line of the notebook, or null when it makes no sense. `about`: the sum is the reported one, since the game told no money. */
function read(x, now) {
  if (x === null || typeof x !== 'object' || !isText(x.id) || !isText(x.key) || !WAYS.includes(x.way) || !(Number.isFinite(x.scu) && x.scu > 0) || !(Number.isFinite(x.sum) && x.sum >= 0) || !(Number.isFinite(x.at) && x.at > 0 && x.at <= now + DAY)) return null;
  const text = (v) => (isText(v) ? v : null);
  return { key: x.key, way: x.way, id: x.id, scu: round(x.scu), sum: Math.round(x.sum), cost: Number.isFinite(x.cost) && x.cost >= 0 ? Math.round(x.cost) : null, place: text(x.place), system: text(x.system), from: text(x.from), at: x.at, by: text(x.by) ?? 'money', ...(x.about === true && { about: true }) };
}
const madeOf = (r) => (r.way === 'sell' && r.cost !== null ? r.sum - r.cost : null);

/** The log with the payments of one visit joined, the oldest first: `keys` are those of its lines. */
function visits(list) {
  const rows = [];
  for (const { key, ...x } of [...list].sort((a, b) => a.at - b.at)) {
    const i = rows.findLastIndex((r) => ['way', 'id', 'place', 'from'].every((k) => r[k] === x[k]) && x.at - r.at < VISIT);
    if (i < 0) { rows.push({ ...x, about: !!x.about, keys: [key] }); continue; }
    const was = rows[i];
    rows[i] = { ...was, scu: round(was.scu + x.scu), sum: was.sum + x.sum, cost: all([was, x], (r) => r.cost), at: x.at, about: was.about || !!x.about, keys: [...was.keys, key] };
  }
  return rows.sort((a, b) => a.at - b.at);
}
/** What came of all of it: for each kind of goods and for each way between two places, the best first. `known`: so many SCU have a profit. `open`: so many sales have none, because nobody knows what the goods had cost. */
function totals(list) {
  const rows = visits(list);
  const sales = rows.filter((r) => r.way === 'sell');
  const sum = (some) => { const known = some.filter((r) => r.cost !== null); return { times: some.length, scu: round(total(some, (r) => r.scu)), got: total(some, (r) => r.sum), made: known.length ? total(known, madeOf) : null, known: round(total(known, (r) => r.scu)), open: some.length - known.length, at: some.at(-1).at }; };
  const best = (a, b) => (b.made ?? -Infinity) - (a.made ?? -Infinity) || b.at - a.at;
  const routes = [...Map.groupBy(sales.filter((r) => r.from && r.place), (r) => [r.id, r.from, r.place].join('|')).values()].map((some) => {
    const last = some.at(-1);
    return { id: last.id, from: last.from, to: last.place, system: last.system, ...sum(some), last: { made: madeOf(last), scu: last.scu, at: last.at } };
  });
  return {
    paid: total(rows.filter((r) => r.way === 'buy'), (r) => r.sum), got: total(sales, (r) => r.sum), made: total(sales, (r) => madeOf(r) ?? 0), open: sales.filter((r) => r.cost === null).length, since: rows[0]?.at ?? null,
    goods: [...Map.groupBy(sales, (r) => r.id)].map(([id, some]) => ({ id, ...sum(some) })).sort(best), routes: routes.sort(best),
  };
}

module.exports = { KEEP, read, visits, totals, madeOf };
