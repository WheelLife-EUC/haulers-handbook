'use strict';
// Does a ship pay for itself? What it brings more an hour than what they do now, how long its price takes to come back, and whether renting it is smarter. api/payback.js brings the figures.
// A ship: { buy: offer, rent: offer or null, ways: [{ kind, perHour (with the money they have), need (the goods to begin with), full: { perHour, need } or null (the same with enough money for a full hold) }] }

const LONG = 10; // hours: what takes longer to come back is better rented
const EVENING = 4; // hours of play for the rent of one day
const WORTH = 0.05; // so much more than without it an evening with a rented ship has to bring, or it is not worth the way to the shop

/** How they do it against what was worked out for the same work with the same ship: 0.5 for half as good. Nobody is made faster than the estimate. */
const pace = (own, reckoned) => (own && reckoned > 0 ? Math.min(1, own.perHour / reckoned) : 1);
const scaled = (w, by) => ({ ...w, perHour: w.perHour * by, full: w.full && { ...w.full, perHour: w.full.perHour * by } });

const PADS = ['XS', 'S', 'M', 'L', 'XL'];
/** Without the ships that cost more than another one which carries as much, takes boxes as large and lands wherever they land. What nobody has written down of the other one speaks for them. */
function worthALook(ships) {
  const box = (s) => Number(String(s.boxes ?? '').split(',').at(-1)) || 0;
  const pad = (s) => PADS.indexOf(s.pad);
  const beats = (t, s) => t.price <= s.price && t.cargo >= s.cargo && box(t) >= box(s) && pad(t) >= 0 && (pad(s) < 0 || pad(t) <= pad(s)) && (t.price < s.price || t.cargo > s.cargo || t.id < s.id);
  return ships.filter((s) => !ships.some((t) => t !== s && beats(t, s)));
}
/**
 * `now`: { perHour } what they make now, or null. `money`: what they have, or null.
 * { way, gain, payback (hours), afford (hours, 0 when they have it), full: { perHour, need, gain, payback } or null, advice }. advice: buy, rent, lease (save for the rent), save (for it), fill (first the money for goods), slow (it comes back, but late), no (it brings no more), null (nobody knows what they make now).
 */
function judge(ship, { now, money }) {
  const by = (f) => ship.ways.toSorted((a, b) => f(b) - f(a))[0];
  if (!ship.ways.length) return null;
  const { price, cost } = ship.buy;
  const way = by((w) => w.perHour);
  const most = by((w) => w.full?.perHour ?? w.perHour);
  const over = (perHour) => { const gain = now ? perHour - now.perHour : null; return { gain, payback: gain > 0 ? price / gain : null }; };
  const { gain, payback } = over(way.perHour);
  const full = most.full && most.full.perHour > way.perHour * 1.05 ? { ...most.full, ...over(most.full.perHour) } : null; // a few percent more are no reason to speak of it
  const afford = money == null ? null : money >= cost ? 0 : now?.perHour > 0 ? (cost - money) / now.perHour : null;
  const goods = (left) => (now && left >= 0 ? way.perHour * (way.need ? Math.min(1, left / way.need) : 1) - now.perHour : 0); // what is paid for the rent is not there for goods, and with less of them a round brings less
  const lends = (left) => !!ship.rent && money != null && goods(left) * EVENING - ship.rent.price > (now?.perHour ?? 0) * EVENING * WORTH;
  const lend = lends(money - ship.rent?.cost) ? 'rent' : money < ship.rent?.cost && lends(money) ? 'lease' : null;
  const advice = gain == null ? null : gain <= 0 ? (full?.gain > 0 ? 'fill' : 'no') : payback <= LONG && money >= cost + (way.need ?? 0) ? 'buy' : lend ?? (payback <= LONG ? 'save' : 'slow');
  return { way, gain, payback, afford, full, advice };
}

module.exports = { LONG, EVENING, pace, scaled, worthALook, judge };
