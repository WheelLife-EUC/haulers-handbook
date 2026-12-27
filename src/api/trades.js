'use strict';
// The trade log. hold.js says what it saw bought and sold, and here it is written down, added up, and deleted when the player wants that.
const { randomUUID } = require('node:crypto');
const { KEEP, read, visits, totals, madeOf } = require('../data/trades');

const NEARLY = 0.1; // the reported price and the one at the counter lie so close together

module.exports = (ctx) => {
  const { book, now } = ctx;
  const list = () => book.get().trades;
  const save = (all) => book.setTrades(all.sort((a, b) => a.at - b.at).slice(-KEEP));
  const paidFor = new Map(); // a line with a reported sum -> what the game told for it since
  ctx.trades = {
    /** Writes one down and answers with it. */
    add(x) { const line = read({ key: randomUUID().slice(0, 8), at: now(), ...x }, now()); if (line) save([...list(), line]); return line; },
    /** Takes these out again, and `back` puts them in. */
    off(lines) { if (lines.length) save(list().filter((x) => !lines.some((l) => l.key === x.key))); },
    back(lines) { const fresh = lines.filter((l) => !list().some((x) => x.key === l.key)); if (fresh.length) save([...list(), ...fresh]); },
    /** The money for a tick by hand has come: from now on its line says what it really was. */
    settle(key, sum) {
      const line = list().find((x) => x.key === key && x.about);
      if (!line) return;
      const got = (paidFor.get(key) ?? 0) + sum;
      paidFor.set(key, got);
      if (Math.abs(got - line.sum) <= NEARLY * line.sum) { const { about, ...rest } = line; save(list().map((x) => (x === line ? { ...rest, sum: Math.round(got) } : x))); }
    },
    /** They put right how much they had bought. */
    corrected(id, was, is) { const line = list().findLast((x) => x.way === 'buy' && x.id === id); const scu = line && line.scu + is - was; if (scu > 0) save(list().map((x) => (x === line ? { ...x, scu } : x))); },
    /** What so much of it is worth where it was sold, to share out one sum over several goods. */
    worth({ id, scu, place }) { const sell = ctx.m.catalog.byId.get(id)?.sell ?? []; return scu * ((sell.find((o) => o.place === place) ?? sell[0])?.price ?? 0); },
  };

  // --- For the pages ---
  const nameOf = (id) => ctx.m.catalog.byId.get(id)?.name ?? id.replace(/^commodity\|/, '').replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const spot = (place, system = null) => place && { place, short: ctx.shop.short(place), ...(system && { system }) };
  /** The newest first, with what is earned on each kind of goods and on each way. Everything in it is worked out from the money. */
  function tradeLog() {
    const { goods, routes, ...sums } = totals(list());
    return {
      on: ctx.settings.get().cargoLog, ...sums, rows: visits(list()).toReversed().map((r) => ({ ...r, name: nameOf(r.id), made: madeOf(r), place: spot(r.place, r.system), from: spot(r.from) })),
      goods: goods.map((g) => ({ ...g, name: nameOf(g.id) })), routes: routes.map(({ system, ...r }) => ({ ...r, name: nameOf(r.id), from: spot(r.from), to: spot(r.to, system) })),
    };
  }
  const changed = () => ctx.emit('book', null);
  /** Deletes these lines, or all of them, and answers with what restoreTrades() puts back. */
  function removeTrades(keys = null) {
    const gone = keys === null ? list() : list().filter((x) => [keys].flat().includes(x.key));
    ctx.trades.off(gone);
    if (gone.length) changed();
    return gone;
  }
  function restoreTrades(lines) {
    ctx.trades.back((Array.isArray(lines) ? lines : []).map((x) => read(x, now())).filter(Boolean));
    changed();
  }
  return { api: { tradeLog, removeTrades, restoreTrades }, hover: {} };
};
