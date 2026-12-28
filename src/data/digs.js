'use strict';
// Rounds of mining and salvage: from the refinery to the rocks and back, or from the shop to the wrecks and back, again and again. What counts is an hour of it.
// Nobody publishes how long it takes to fill a hold, so that is a guess until the player says it or has flown such rounds.
const { COMES_BACK } = require('./mining');
const { oreKey } = require('./deposits');

const STOP = 6; // minutes at a station for landing and the counter
const SWAP = 6; // minutes to change into the ship that carries the goods, there and back
const MOST = 4; // rounds of ore that are sold together
const USUAL = 30; // of 100 spots in a good field have rocks. Where fewer do, one looks longer
const LONGEST = 4; // times as long at most
const SHARE = 0.5; // of the time to fill a hold goes by with looking
const [FEWEST, LATEST] = [5, 240]; // minutes that can be one filling
const KEPT = 10; // fillings to remember

const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
const above = (n) => Number.isFinite(n) && n > 0;

/** What is in 1 SCU of the rocks there, as ore key → SCU, over all rocks as often as they turn up. The rest is worthless stone. */
function mixOf(group) {
  const known = group.items.filter((i) => i.share > 0);
  const all = sum(known, (i) => i.share);
  const mix = new Map();
  for (const i of known) for (const c of i.inside ?? []) { const key = oreKey(c.name); mix.set(key, (mix.get(key) ?? 0) + (i.share / all) * ((c.min + c.max) / 200)); }
  return mix;
}
/** A guess at the minutes to fill it, as long as nobody knows better. */
const guess = (what, size) => (what === 'mining' ? (size <= 40 ? 30 : 60) : Math.max(30, Math.round(size / 20) * 10));
/** Minutes to fill a hold: what the player said, else the middle one of their own last rounds, else the guess. */
function fillOf(own, what, size) {
  const seen = [...(own?.seen ?? [])].sort((a, b) => a - b);
  if (above(own?.set)) return { minutes: own.set, by: 'said' };
  return seen.length ? { minutes: seen[Math.floor(seen.length / 2)], by: 'flown', rounds: seen.length } : { minutes: guess(what, size), by: 'guess' };
}
const fits = (minutes) => Number.isFinite(minutes) && minutes >= FEWEST && minutes <= LATEST;
/** The minutes in this field: where there is less to find one looks longer. */
const minutesIn = (fill, chance) => fill * (1 - SHARE + SHARE * Math.min(LONGEST, Math.max(1, USUAL / (chance || 1))));

/** The spot of a field that is nearest to a place, as { at, out }, or null. `area.spots`: { place, system }. */
function nearest(area, from, flight) {
  let best = null;
  for (const at of area.spots) { const out = flight(from, at); if (out != null && (!best || out < best.out)) best = { at, out }; }
  return best;
}
/**
 * The best round of mining in one field, or null. `ores(key)`: { name, refineries: [{ station, system, bonus }], sells: [offer] } or null. `carry`: SCU that the ship for the goods takes, `flight(a, b)` seconds or null, `fee(station)` aUEC for 1 SCU that comes out, or null.
 */
function mineRound(area, group, { hold, carry, fill, ores, flight, fee = () => null }) {
  const mix = [...mixOf(group)].flatMap(([key, part]) => { const o = ores(key); return o?.sells.length ? [{ key, part, ...o }] : []; });
  const stations = new Map(mix.flatMap((o) => o.refineries.map((r) => [r.station, { place: r.station, system: r.system }])));
  const shops = new Map(mix.flatMap((o) => o.sells.map((s) => [s.terminalId, s])));
  const work = minutesIn(fill, group.chance) * 60;
  let best = null;
  for (const station of stations.values()) {
    const near = station.system === area.system ? nearest(area, station, flight) : null;
    if (!near) continue;
    const { at, out } = near;
    const paid = fee(station.place);
    const goods = mix.map((o) => ({ ...o, back: hold * o.part * COMES_BACK[3] * (1 + (o.refineries.find((r) => r.station === station.place)?.bonus ?? 0) / 100) }));
    for (const shop of shops.values()) {
      const sold = goods.flatMap((g) => { const offer = g.sells.find((s) => s.terminalId === shop.terminalId); return offer ? [{ key: g.key, name: g.name, back: g.back, offer }] : []; });
      const [back, far] = [sum(sold, (g) => g.back), flight(station, shop)];
      if (!sold.length || far == null) continue;
      const here = far === 0;
      const every = here || !above(carry) ? MOST : Math.max(1, Math.min(MOST, Math.floor(carry / back)));
      const part = here || !above(carry) ? 1 : Math.min(1, carry / (back * every));
      const worth = sum(sold, (g) => g.offer.price * Math.min(g.back * part, g.offer.demand == null ? Infinity : g.offer.demand / every));
      const cost = (paid ?? 0) * sum(goods, (g) => g.back);
      const seconds = 2 * out + work + STOP * 60 + (here ? 0 : 2 * far + (STOP + SWAP) * 60) / every;
      const perHour = ((worth - cost) * 3600) / seconds;
      if (worth > cost && (!best || perHour > best.perHour)) best = { at, station, shop, sold: sold.sort((a, b) => b.back * b.offer.price - a.back * a.offer.price), back, worth, cost: paid == null ? null : cost, profit: worth - cost, every, here, flights: { out, far }, work, seconds, perHour };
    }
  }
  return best;
}
/** The best round of salvage in one field, or null: the hold full of what is scraped off the hulls, sold where it brings the most in an hour. */
function scrapeRound(area, { hold, fill, sells, flight, chance }) {
  const work = minutesIn(fill, chance) * 60;
  let best = null;
  for (const shop of sells) {
    const near = shop.system === area.system ? nearest(area, shop, flight) : null;
    if (!near) continue;
    const { at, out } = near;
    const back = shop.demand == null ? hold : Math.min(hold, shop.demand);
    const seconds = 2 * out + work + STOP * 60;
    const perHour = (back * shop.price * 3600) / seconds;
    if (perHour > (best?.perHour ?? 0)) best = { at, station: null, shop, back, worth: back * shop.price, cost: null, profit: back * shop.price, every: 1, here: false, flights: { out, far: 0 }, work, seconds, perHour };
  }
  return best;
}

module.exports = { STOP, KEPT, fits, fillOf, guess, mixOf, minutesIn, mineRound, scrapeRound };
