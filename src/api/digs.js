'use strict';
// Rounds of mining and salvage for the pages, and the one that is followed: what stands on its stops, and how long the player takes to fill the hold. What a round brings is worked out in data/digs.js.
const { STOP, KEPT, fits, fillOf, mineRound, scrapeRound } = require('../data/digs');
const { boils } = require('../data/mining');
const { inFull } = require('../data/places');
const { options } = require('./shape');

const RMC = 'Recycled Material Composite';
const SPECIAL = /Wikelo|Edition|Alliance/; // the same ship once more

module.exports = (ctx) => {
  const { book } = ctx;
  const WHAT = ['mining', 'salvage'];
  /** The ships that can do it, the player's own first and then the smallest: { id, name, size, cargo, mine }. `size`: what goes in on one round. */
  function shipsFor(what) {
    const { shipId, owned = [] } = ctx.coach.player();
    const mine = new Set([shipId, ...owned].filter(Boolean));
    return ctx.m.catalog.list.filter((e) => e.kind === 'ship').flatMap((e) => {
      const f = ctx.coach.ship(e.id);
      const size = what === 'mining' ? !f?.ground && f?.ore : f?.salvage && f.cargo;
      return size > 0 && (mine.has(e.id) || (!SPECIAL.test(e.name) && (e.buy.length || e.rent.length))) ? [{ id: e.id, name: e.name, size, cargo: f.cargo ?? 0, mine: mine.has(e.id) }] : [];
    }).sort((a, b) => (b.id === shipId) - (a.id === shipId) || b.mine - a.mine || a.size - b.size || a.name.localeCompare(b.name));
  }
  const full = ({ place, system }) => { const p = ctx.shop.place({ place, system }); return { place: p ? inFull(p) : place, system, placeId: p?.id ?? null }; };
  /** Seconds from one place to the other for this ship, 0 at the same place, null when nobody knows or a jump point lies between. */
  function flights(shipId) {
    const known = new Map();
    return (a, b) => {
      const key = [a.system, a.place, b.system, b.place].join('|');
      if (!known.has(key)) { const [from, to] = [full(a), full(b)]; const f = from.place === to.place ? { seconds: 0 } : ctx.shop.flight(to, { from, shipId }); known.set(key, !f || f.jumps ? null : f.seconds ?? null); }
      return known.get(key);
    };
  }
  /** What to call the spot: a field of several places by the one to fly to, a belt of many bases by its own name. */
  const spotName = (field, place) => (field.includes(place) ? ctx.shop.short(place) : field);
  const counted = (list) => { const good = list.filter((s) => s.counts && !s.tight); return good.length ? good : list.filter((s) => s.counts); };
  const idOf = (what, ship, area, station, shop) => [what, ship.id, area.id ?? area.areaId, station?.place ?? '', shop.terminalId].join('|');

  function row(what, ship, area, r, chance) {
    const { station, shop } = r;
    const offers = what === 'mining' ? r.sold.map((g) => g.offer) : [shop];
    const goods = what === 'mining' ? r.sold.map(({ key, name, back, offer }) => ({ key, name, scu: back, price: offer.price })) : [{ key: null, name: RMC, scu: r.back, price: shop.price }];
    const near = ctx.shop.flight(full(station ?? shop));
    return {
      id: idOf(what, ship, area, station, shop), what, area: { id: area.id ?? area.areaId, name: area.name ?? area.area, system: area.system, place: r.at.place, spot: spotName(area.name ?? area.area, r.at.place), chance }, station: station && { ...full(station), short: ctx.shop.short(station.place) },
      shop: { place: shop.place, system: shop.system, placeId: shop.placeId ?? null, shop: shop.shop, terminalId: shop.terminalId, short: ctx.shop.short(shop.place || shop.shop) }, goods, back: r.back, every: r.every, here: r.here, perHour: r.perHour, profit: r.profit, cost: r.cost,
      minutes: Math.round(r.seconds / 60), work: Math.round(r.work / 60), out: Math.round(r.flights.out / 60), far: Math.round(r.flights.far / 60), oldest: Math.min(...offers.map((o) => o.updatedAt)), room: offers.every((o) => o.demand != null), unsafe: area.system !== 'Stanton', away: near?.jumps ?? 0, marked: ctx.danger?.of([{ place: r.at.place, system: area.system }, station, shop].filter(Boolean)) ?? [],
    };
  }
  /**
   * The best round in each field, the most an hour first. `what` is mining or salvage, `ship` the id of the one to do it with, else their own or the smallest that can.
   * { what, ships, ship, fill: { minutes, by: said | flown | guess, rounds }, carry: { name, cargo } or null, rows, stop }
   */
  const digs = (o) => rounds(o, !!ctx.danger?.avoid());
  /** `leaves`: without the places the player marked. The round they are on stays whole. */
  function rounds(o, leaves) {
    const open = (x) => !leaves || ctx.danger.fine(x);
    const { what: asked, ship: wish = null } = options(o);
    const what = WHAT.includes(asked) ? asked : 'mining';
    const ships = shipsFor(what);
    const ship = ships.find((s) => s.id === wish) ?? ships[0] ?? null;
    const none = { what, ships, ship, fill: null, carry: null, rows: [], stop: STOP, marks: ctx.danger?.count() ?? 0 };
    if (!ship) return none;
    const fill = fillOf(book.get().digs[ship.id], what, ship.size);
    const flight = flights(ship.id);
    const me = ctx.coach.player();
    const [own] = [ctx.coach.ship(me.shipId)].filter(Boolean);
    const carry = [{ name: ship.name, cargo: ship.cargo }, own && { name: own.name, cargo: ctx.settings.get().scu ?? own.cargo ?? 0 }].filter((s) => s?.cargo > 0).sort((a, b) => b.cargo - a.cargo)[0] ?? null;
    const rows = what === 'mining' ? mining(ship, { fill: fill.minutes, carry: carry?.cargo ?? 0, flight, open }) : salvage(ship, { fill: fill.minutes, flight, open });
    return { ...none, fill, carry, rows: rows.sort((a, b) => b.perHour - a.perHour) };
  }
  function mining(ship, { fill, carry, flight, open }) {
    const known = new Map();
    const ores = (system) => (key) => {
      const at = `${system}|${key}`;
      if (!known.has(at)) { const x = ctx.api.ore(key, { system, guided: false }); known.set(at, x && !x.volatility ? { name: x.refinedName ?? x.name, refineries: x.refineries.filter((r) => r.system === system && open({ place: r.station, system })), sells: counted(x.sells.filter(open)) } : null); }
      return known.get(at);
    };
    return ctx.m.areas.flatMap((a) => {
      const group = a.groups.find((g) => g.kind === 'ship');
      const s = { ...a, spots: spotsOf(a).filter(open) };
      const r = group && mineRound(s, group, { hold: ship.size, carry, fill, ores: ores(s.system), flight, fee: (station) => ctx.api.refineryFee(ctx.shop.short(station))?.fee ?? null });
      return r ? [row('mining', ship, s, r, group.chance)] : [];
    });
  }
  function salvage(ship, { fill, flight, open }) {
    const { goods, areas } = ctx.api.salvage({ guided: false });
    const sells = counted((goods.find((g) => g.name === RMC)?.sellAt ?? []).filter(open));
    return areas.flatMap((a) => {
      const area = { ...a, spots: spotsOf(a).filter(open) };
      const r = scrapeRound(area, { hold: ship.size, fill, sells, flight, chance: a.chance });
      return r ? [row('salvage', ship, area, r, a.chance)] : [];
    });
  }
  const spotsOf = (a) => a.places.filter((place) => !boils(place, a.parent)).map((place) => ({ place, system: a.system }));
  const partsOf = (id) => { const [what, ship, ...rest] = typeof id === 'string' ? id.split('|') : []; return WHAT.includes(what) && ship && rest.length === 3 ? { what, ship } : null; };
  /** One round by its id, with the numbers of today. `row` is null when it no longer pays, or when another shop or refinery is better for that field now: `other` is that one. */
  function dig(id) {
    const parts = partsOf(id);
    const { rows, ...all } = rounds(parts ?? {}, false);
    const area = parts && id.split('|')[2];
    const row = parts ? rows.find((r) => r.id === id) ?? null : null;
    return { ...all, row, other: !row && area ? rows.find((r) => r.area.id === area) ?? null : null };
  }
  /** How long the player takes to fill the hold of this ship. Null goes back to their own rounds, or to the guess. */
  function digMinutes(shipId, minutes) {
    if (!ctx.coach.ship(shipId)) return;
    const { seen = [] } = book.get().digs[shipId] ?? {};
    book.setDig(shipId, { set: fits(minutes) ? Math.round(minutes) : null, seen });
    ctx.emit('book', null);
  }

  ctx.digs = {
    /** The way of a round for the notebook, or null: its stops and that it is the first round. */
    way(id) {
      const parts = partsOf(id);
      const { row: r, other } = parts ? dig(id) : {};
      const x = r ?? other;
      if (!x) return null;
      const [top] = x.goods;
      const rocks = { place: x.area.place, system: x.area.system, how: 'rocks', name: x.area.spot, area: x.area.id, key: top.key, count: top.key && ctx.api.ore(top.key, { system: x.area.system })?.found.find((f) => f.areaId === x.area.id)?.share };
      const buyer = { place: x.shop.place, system: x.shop.system, placeId: x.shop.placeId, short: x.shop.shop, how: 'buyer', key: top.name, top: top.price, at: x.oldest, every: x.every, goods: x.goods.map((g) => g.name).slice(0, 4), brings: Math.round(x.profit) };
      return { id: x.id, kind: 'dig', stops: [rocks, x.station && { place: x.station.place, system: x.station.system, how: 'refinery', key: top.key }, buyer].filter(Boolean), amounts: null, run: null, done: [], since: ctx.now(), loop: { key: x.id, n: 0, lap: 1, made: 0, was: Math.round(x.perHour) } };
    },
    /** So long it took to fill the hold on this round. What is far too short or too long was something else. Gives back what takes it back. */
    filled(id, ms) {
      const parts = partsOf(id);
      const minutes = Math.round(ms / 60000);
      if (!parts || !fits(minutes)) return null;
      const before = book.get().digs[parts.ship] ?? { set: null, seen: [] };
      book.setDig(parts.ship, { ...before, seen: [...before.seen, minutes].slice(-KEPT) });
      return () => book.setDig(parts.ship, before);
    },
    what: (id) => partsOf(id)?.what ?? null,
  };
  return { api: { digs, dig, digMinutes }, hover: {} };
};
