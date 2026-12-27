'use strict';
// What players reported of one cargo at one shop since the game has its newest version: the price, and how much lay there. The price site gives it for one shop at a time.
// The helper's own marks (history.js) begin on the day it was installed. These reach further back, and only they know the amounts.

const SAME = 120; // seconds. The site writes the same report into both of its lists, not always in the same second
const ENOUGH = 3; // amounts, before one of them is called the usual one
const [NONE, FULL] = [1, 7]; // the words for a shelf with nothing on it, and for one with no room left
const [AT, SELL, BUY, STOCK, ROOM] = [0, 1, 2, 3, 4];
const above = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/** [second, what the shop paid, what it asked, how much it had, how much it had room for], the oldest first. An amount is null where nobody named one: a zero counts only beside the word for it. */
function slimPast(rows) {
  if (!Array.isArray(rows)) return null;
  const amount = (scu, status, zero) => above(scu) || (status === zero ? 0 : null);
  return rows.filter((r) => above(r?.date_added) && (above(r.price_sell) || above(r.price_buy))).map((r) => [
    r.date_added, above(r.price_sell), above(r.price_buy), above(r.price_buy) ? amount(r.scu_buy, r.status_buy, NONE) : null, above(r.price_sell) ? amount(r.scu_sell, r.status_sell, FULL) : null,
  ]).sort((a, b) => a[AT] - b[AT]);
}
const isPast = (page) => Array.isArray(page?.rows) && page.rows.every((r) => Array.isArray(r) && r.length === 5 && r.slice(0, 3).every(Number.isFinite));

/** The own marks of a shop with those reports between them, as marks again. `times` are the seconds of all reports that are known, each once. */
function joined(marks, rows) {
  const points = marks.flatMap(([first, last, sell, buy]) => [[first, sell, buy], ...(last > first ? [[last, sell, buy]] : [])]);
  const known = points.slice();
  for (const [at, sell, buy] of rows) if (!known.some((p) => Math.abs(p[0] - at) <= SAME && p[1] === sell && p[2] === buy)) points.push([at, sell, buy]);
  const out = [];
  for (const [at, sell, buy] of points.sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && last[2] === sell && last[3] === buy) last[1] = at; else out.push([at, at, sell, buy]);
  }
  return { marks: out, times: points.map(([at]) => at) };
}

/** How much a shop had (buy), or had room for (sell), report by report. Times in ms. */
const amountsOf = (rows, side) => rows.map((r) => ({ at: r[AT] * 1000, amount: r[side === 'buy' ? STOCK : ROOM] })).filter((x) => x.amount !== null);
/** The least, the most and the middle one of them, or null when nobody named an amount. */
function stockOf(rows, side) {
  const amounts = amountsOf(rows, side);
  if (!amounts.length) return null;
  const all = amounts.map((x) => x.amount).sort((a, b) => a - b);
  return { low: all[0], high: all.at(-1), usual: all.length >= ENOUGH ? all[Math.floor(all.length / 2)] : null, reports: all.length, amounts };
}

module.exports = { slimPast, isPast, joined, amountsOf, stockOf };
