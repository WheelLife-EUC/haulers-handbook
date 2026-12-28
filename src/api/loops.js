'use strict';
// Trade loops for the pages, and the next flight of the one that is followed. What makes a good loop stands in data/loops.js.
const { findLoops, loopOf, bestOf, STOP, HOURS } = require('../data/loops');
const { options } = require('./shape');

const KEPT = 0.8; // of the money, as for runs: whoever plays with "Guide me" keeps a fifth

module.exports = (ctx) => {
  const T = ctx.trading;
  /** With what: as for the list of all runs, so nothing is held back for the star system one stays in. */
  function means(o) {
    const me = T.means({ ...options(o), system: null, guided: false });
    if (ctx.coach.guides() && me.with.money != null) me.with.spend = me.with.money * KEPT;
    return me;
  }
  const loads = (w) => T.lands(w) && T.loads(w.from) && T.loads(w.to); // only there anybody knows how long the loading takes
  const isCity = (o) => ctx.shop.place(o)?.kind === 'City';
  const known = (me) => ({
    scu: me.with.scu, money: me.with.spend, box: me.with.box, stop: (o) => (isCity(o) ? STOP.City : STOP.other),
    flight: (a, b) => { const f = T.between(a, b, me); return !f || f.jumps ? null : f.seconds; },
  });
  const oldest = (l) => Math.min(...l.legs.flatMap((x) => [x.from.updatedAt, x.to.updatedAt]));
  const place = (o) => ({ place: o.place, system: o.system, placeId: o.placeId ?? null, shop: o.shop, terminalId: o.terminalId, short: ctx.shop.short(o.place || o.shop) });
  function dress(l, me) {
    const legs = l.legs.map((x) => { const run = T.dress({ ...x, tight: [], oldest: Math.min(x.from.updatedAt, x.to.updatedAt) }, me); return { ...x, key: run.key, from: run.from, to: run.to, warnings: run.warnings, minutes: Math.round(x.seconds / 60) }; });
    return { ...l, stops: l.stops.map(place), legs, system: l.stops[0].system, minutes: Math.round(l.seconds / 60), oldest: oldest(l), unsure: legs.filter((x) => x.to.demand == null).length };
  }

  /** The good loops, the most an hour first. `start` as in runs(): only those over a shop there. `ask` names what nobody told yet, as there. */
  function loops(o) {
    const me = means(o);
    const none = { rows: [], ask: me.ask, with: me.with, pace: null, stop: STOP, hours: HOURS, marks: ctx.danger?.count() ?? 0 };
    if (me.ask) return none;
    const { start = null } = options(o);
    const rows = findLoops(T.gather(me, { open: true }).flat().filter(loads), { ...known(me), start: start && T.startsAt(start) });
    return { ...none, rows: rows.map((l) => dress(l, me)), pace: ctx.travel.pace(me.shipId) };
  }
  /** One loop by its key, the numbers of its shops in the order they are flown to. `loop` is null when one of its flights no longer pays. */
  function loop(key, o) {
    const me = means(o);
    const none = { loop: null, ask: me.ask, with: me.with, pace: null, stop: STOP, hours: HOURS };
    if (me.ask || !stopsOf(key)) return none;
    const at = new Set(stopsOf(key));
    const got = loopOf(T.gather(me, { from: (x) => at.has(x.terminalId), to: (x) => at.has(x.terminalId) }).flat().filter(loads), key, known(me));
    return { ...none, loop: got && dress(got, me), pace: ctx.travel.pace(me.shipId) };
  }
  const stopsOf = (key) => { const all = /^\d+(?:-\d+){1,3}$/.test(key) ? key.split('-').map(Number) : null; return all && new Set(all).size === all.length ? all : null; };

  /**
   * The flight of a loop that comes next: { run, amounts, loop }, or null when none of them pays any more. A flight for which there is nothing to buy now is left out, so they fly on empty to the next shop.
   * The cargo is chosen anew each time: what brings the most between these two shops now. `money` is what they have by then.
   */
  function onward({ key, n, lap, made = 0, run: last = null }, { money, step = 1 } = {}) {
    const all = stopsOf(key);
    if (!all) return null;
    const me = means({ ...(money != null && { money }) });
    if (me.ask) return null;
    for (let i = step; i < step + all.length; i++) {
      const at = (n + i) % all.length;
      const [a, b] = [all[at], all[(at + 1) % all.length]];
      const got = bestOf(T.gather(me, { from: (x) => x.terminalId === a, to: (x) => x.terminalId === b }).flat(), null, { scu: me.with.scu, money: me.with.spend, box: me.with.box });
      if (got) return { run: [got.way.id, a, b].join(':'), amounts: { [got.way.id]: got.load }, loop: { key, n: at, lap: lap + Math.floor((n + i) / all.length), made, ...(last && { last }) } };
    }
    return null;
  }
  /** Only the best loop, for whoever holds many ships side by side: fewer are flown on paper, and nothing is dressed. */
  function best(o) {
    const me = means(o);
    return me.ask ? null : findLoops(T.gather(me).flat().filter(loads), { ...known(me), tried: 60, limit: 1 })[0] ?? null;
  }
  ctx.loops = { best, onward, begin(key) { const got = onward({ key, n: 0, lap: 1 }, { step: 0 }); const was = got && Math.round(loop(key).loop?.perHour ?? 0); return got && { ...got, loop: { ...got.loop, ...(was > 0 && { was }) } }; } }; // was: what an hour of it brought when they began
  return { api: { loops, loop }, hover: {} };
};
