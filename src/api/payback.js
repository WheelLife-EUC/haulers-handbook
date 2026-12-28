'use strict';
// Which ship pays for itself: every ship with a price in aUEC that hauls more than theirs, mines or salvages, held against what they make an hour now. The sums stand in data/payback.js.
const { LONG, EVENING, pace, scaled, worthALook, judge } = require('../data/payback');
const { ratesOf, rateOf } = require('../data/money');
const { options } = require('./shape');

const LEAST = 8; // SCU: with less room nobody trades for a living
const PLENTY = 1e9; // aUEC, so that only the hold and the shops say how much is carried
const FULL = 0.95; // of the hold: more goods for more money would not fit
const SLICE = 12; // ms, then the window gets its turn
const WORKS = { loop: ['run'], mining: ['dig|mining'], salvage: ['dig|salvage'] };
const breath = () => new Promise((done) => { setImmediate(done); });

module.exports = (ctx) => {
  const [keepNow, keepFull] = [ctx.money.keeper(), ctx.money.keeper()];
  /** What was worked out for one ship stays as long as everything it stands on. */
  const once = (keep, facts, id, make) => { const got = keep(facts, () => new Map()); if (!got.has(id)) got.set(id, make()); return got.get(id); };
  const ofLoop = (l) => l && { perHour: l.perHour, need: l.need, scu: Math.max(...l.legs.map((x) => x.scu)), minutes: Math.round(l.seconds / 60), key: l.key, stops: l.stops.map((o) => ctx.shop.short(o.place || o.shop)), system: l.stops[0].system, oldest: Math.min(...l.legs.flatMap((x) => [x.from.updatedAt, x.to.updatedAt])) };
  const facts = () => [ctx.shop.from(), ctx.shop.home(), ctx.coach.guides(), ctx.book.get().shelves];
  const loopNow = (shipId) => { const { money } = ctx.coach.player(); return money == null ? null : once(keepNow, [...facts(), money], shipId, () => ofLoop(ctx.loops.best({ shipId }))); };
  const loopFull = (shipId) => once(keepFull, facts(), shipId, () => ofLoop(ctx.loops.best({ shipId, money: PLENTY })));

  /** Trade with this ship: what their money brings with it, and what a full hold would. */
  function trade(shipId, hold) {
    const now = loopNow(shipId);
    const full = now && now.scu >= hold * FULL ? null : loopFull(shipId);
    if (!now && !full) return [];
    return [{ kind: 'loop', perHour: now?.perHour ?? 0, need: now?.need ?? full.need, full: full && { perHour: full.perHour, need: full.need }, sure: 'prices', at: now ?? full, oldest: (now ?? full).oldest }];
  }
  function dig(what, shipId) {
    const got = ctx.money.digs(what).find((d) => d.ship.id === shipId);
    const top = got?.rows[0];
    return top ? [{ kind: what, perHour: top.perHour, need: 0, full: null, sure: got.fill.by === 'guess' ? 'guess' : 'timed', at: { id: top.id, stops: [top.area.spot, top.shop.short], system: top.area.system, minutes: top.minutes }, oldest: top.oldest }] : [];
  }
  const waysOf = (shipId, hold) => [...(hold >= LEAST ? trade(shipId, hold) : []), ...dig('mining', shipId), ...dig('salvage', shipId)];
  const fits = (s) => s.flying && !s.roles.includes('ground');

  /** What they make an hour now: as they really did it, whatever it was, else the best of trade, mining and salvage with the ship they have, else the best other work they can take. `paces`: how they do each work against the estimate. */
  function present() {
    const me = ctx.coach.player();
    const rates = ratesOf(ctx.book.get().sessions);
    const own = ctx.api.ships({}).rows.find((s) => s.id === me.shipId);
    const ways = own ? waysOf(own.id, ctx.trading.means({}).with.scu ?? 0) : [];
    const paces = Object.fromEntries(Object.entries(WORKS).map(([kind, works]) => [kind, pace(rateOf(rates, works), ways.find((w) => w.kind === kind)?.perHour)]));
    const [real] = [...new Set([...rates.keys()].filter((key) => key !== 'other'))].map((key) => ({ key, ...rateOf(rates, [key]) })).filter((r) => r.perHour).sort((a, b) => b.perHour - a.perHour);
    const ship = own && { id: own.id, name: own.name, cargo: own.cargo };
    if (real) return { ship, paces, now: { perHour: real.perHour, by: 'own', minutes: real.minutes, work: nameOf(real.key) } };
    const [best] = ways.filter((w) => w.perHour > 0).sort((a, b) => b.perHour - a.perHour);
    if (best) return { ship, paces, now: { perHour: best.perHour, by: 'reckoned', work: best.kind } };
    const other = ctx.money.best({}).rows.find((r) => r.can === 'yes' && !r.once && !r.rent);
    return { ship, paces, now: other ? { perHour: other.hour.low, by: 'other', work: other.name } : null };
  }
  const nameOf = (key) => ctx.book.get().sessions.flatMap((s) => s.acts).findLast((a) => a.key === key)?.work ?? null;

  const offer = (o) => o && { price: o.price, cost: o.cost ?? o.price, place: o.place, system: o.system, placeId: o.placeId ?? null, shop: o.shop, here: !!o.here, short: o.short, terminalId: o.terminalId, updatedAt: o.updatedAt };
  function row(s, me, money) {
    const buy = offer(s.buyPick);
    const got = judge({ buy, rent: offer(s.rentPick), ways: waysOf(s.id, s.cargo ?? 0).map((w) => scaled(w, me.paces[w.kind])) }, { now: me.now, money });
    return got && { id: s.id, name: s.name, cargo: s.cargo, crew: s.crewMin > 1 ? s.crewMin : null, buy, rent: offer(s.rentPick), short: money == null ? null : Math.max(0, buy.cost - money), ...got };
  }

  /**
   * The ships that bring more than theirs, the soonest paid for first: { rows, now, ship, money, less, dear, long, evening }. `ship` in the options asks for only that one, whatever it brings, and `all` for those, too, that cost more than another one which carries as much: `dear` counts them.
   * `now` is what they make an hour: { perHour, by: own | reckoned | other, work }, or null. `less` counts the ships that bring no more.
   */
  async function paysOff(o) {
    const { ship: only = null, all: every = false } = options(o);
    const { money } = ctx.coach.player();
    const me = present();
    const digs = new Set(['mining', 'salvage'].flatMap((what) => ctx.money.digs(what).map((d) => d.ship.id)));
    const hold = Math.max(LEAST - 1, me.ship?.cargo ?? 0);
    const some = ctx.api.ships({}).rows.filter((s) => s.buyPick && fits(s) && (only ? s.id === only : s.id !== me.ship?.id && (s.cargo > hold || digs.has(s.id))));
    const good = new Set(worthALook(some.filter((s) => !digs.has(s.id)).map((s) => ({ ...s, price: s.buyPick.price }))).map((s) => s.id));
    const looked = only || every ? some : some.filter((s) => digs.has(s.id) || good.has(s.id));
    const all = [];
    let began = performance.now();
    for (const s of looked) { const got = row(s, me, money); if (got) all.push(got); if (performance.now() - began > SLICE) { await breath(); began = performance.now(); } }
    const rows = only || !me.now ? all : all.filter((r) => !['no'].includes(r.advice));
    const soon = (r) => r.payback ?? (r.full?.payback != null ? 1e6 + r.full.payback : Infinity);
    return { rows: rows.sort((a, b) => soon(a) - soon(b) || b.way.perHour - a.way.perHour), now: me.now, ship: me.ship, money: money ?? null, less: all.length - rows.length, dear: some.length - looked.length, long: LONG, evening: EVENING };
  }
  return { api: { paysOff }, hover: {} };
};
