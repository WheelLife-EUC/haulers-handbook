'use strict';
// The log of refinery orders. orders.js says what it read off the terminal, and here it is written down, added up, and deleted when the player wants that.
const { KEEP, read, totals, paidAt, scuOf } = require('../data/refined');
const { options } = require('./shape');

module.exports = (ctx) => {
  const { book, now } = ctx;
  const list = () => book.get().refined;
  const save = (all) => book.setRefined(all.sort((a, b) => a.at - b.at).slice(-KEEP));
  const dropped = new Map(); // lines whose timer was taken away while it ran: that was a mistake, or no order. "Undo" brings both back
  ctx.refined = {
    /** The key of a line is that of its timer. */
    add(x) { const line = read({ at: now(), ...x }, now()); if (line && !list().some((y) => y.key === line.key)) save([...list(), line]); },
    /** What could be read only later. What is known already stays. */
    fill(key, more) { const was = list().find((x) => x.key === key); if (was) save(list().map((x) => (x === was ? read({ ...was, ...(!was.goods.length && more.goods && { goods: more.goods }), place: was.place ?? more.place }, now()) ?? was : x))); },
    timerGone(t) { const line = t.until > now() && list().find((x) => x.key === t.id); if (line) { dropped.set(t.id, line); save(list().filter((x) => x !== line)); } },
    timerBack(id) { const line = dropped.get(id); if (line) { dropped.delete(id); save([...list(), line]); } },
  };

  const entry = (id) => ctx.m.catalog.byId.get(id) ?? null;
  const nameOf = (id) => entry(id)?.name ?? id.replace(/^commodity\|/, '').replace(/\b[a-z]/g, (c) => c.toUpperCase());
  /** The best price that somebody pays for it now. Old reports only where there are no others. */
  function best(id) { const sell = entry(id)?.sell ?? []; const fresh = sell.filter((o) => !o.old); return (fresh.length ? fresh : sell).reduce((a, b) => (a && a.price >= b.price ? a : b), null); }
  /** The newest first. `worth`: what its goods bring now at the best price, `priced`: the oldest of those prices. Null as long as nobody buys one of them. */
  function orderLog() {
    const rows = list().toReversed().map((r) => {
      const offers = r.goods.map((g) => best(g.id));
      const known = offers.length > 0 && offers.every(Boolean);
      return { ...r, scu: scuOf(r), goods: r.goods.map((g) => ({ ...g, name: nameOf(g.id) })), worth: known ? Math.round(r.goods.reduce((n, g, i) => n + g.scu * offers[i].price, 0)) : null, priced: known ? Math.min(...offers.map((o) => o.updatedAt ?? Infinity)) : null };
    });
    const worth = rows.filter((r) => r.worth !== null);
    return { ...totals(list()), rows, worth: worth.length ? worth.reduce((n, r) => n + r.worth, 0) : null, left: worth.length ? worth.reduce((n, r) => n + r.worth - (r.cost ?? 0), 0) : null, priced: worth.length ? Math.min(...worth.map((r) => r.priced)) : null, free: worth.filter((r) => r.cost === null).length, open: rows.length - worth.length };
  }
  /** What this player paid at a refinery for 1 SCU, see paidAt(). `place`: its short name, as the timers write it. */
  const refineryFee = (place, method = null) => (typeof place === 'string' ? paidAt(list(), place, method) : null);
  /** An order that they typed in: its timer says what and where, the page knows the method. */
  function noteOrder(id, o) {
    const t = ctx.api.timers().find((x) => x.id === id);
    const { method = null, cost = null } = options(o);
    if (t && !t.over) ctx.refined.add({ key: t.id, goods: t.load ? [{ id: t.load.id, scu: t.load.scu }, ...(t.load.more ?? [])] : [], time: t.left, place: / at (.+)$/.exec(t.text)?.[1] ?? null, method, cost });
    if (t && !t.over) ctx.next?.refining(true);
  }
  const changed = () => ctx.emit('book', null);
  /** Deletes these lines, or all of them, and answers with what restoreOrders() puts back. */
  function removeOrders(keys = null) {
    const gone = keys === null ? list() : list().filter((x) => [keys].flat().includes(x.key));
    if (gone.length) { save(list().filter((x) => !gone.includes(x))); changed(); }
    return gone;
  }
  function restoreOrders(lines) {
    const fresh = (Array.isArray(lines) ? lines : []).map((x) => read(x, now())).filter((x) => x && !list().some((y) => y.key === x.key));
    if (fresh.length) save([...list(), ...fresh]);
    changed();
  }
  return { api: { orderLog, refineryFee, noteOrder, removeOrders, restoreOrders }, hover: {} };
};
