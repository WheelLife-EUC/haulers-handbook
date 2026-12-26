'use strict';
// The one rule for every price: which reports count, where to sell, where to buy, and what a price means.
// Nothing is read or fetched here. The clock, the flight to an offer and whether the ship can land there are handed in; api/shop.js does that for all parts.

const DAY = 86400000;
const [EMPTY, FULL] = [1, 7]; // UEX stock codes: nothing left to buy, and no room for more
const R = {
  FRESH: 7, STALE: 14, // days. As soon as one report is fresh, stale ones no longer answer
  CLEARLY: 1.1, // a place behind a jump tunnel has to pay more than this times the best one without
  LEAVE: 3000, MINUTE: 1000, TUNNEL: 5000, AGE: 100, // aUEC. What it is worth to a buyer not to take off, a minute of flight, a tunnel, a day of age
  LOST: { minutes: 15, jumps: 1, days: 60 }, // counted where the way or the date of a report is not known
  LONE: 3, NOTE: 0.03, // times the usual price, and the difference from it that is worth a word
  LITTLE: 5000, COUNTER: 1000, // aUEC. Too small a saving to go another way for, and what each further counter in one place counts
  YIELD: 0.45, // what refining leaves of raw ore, roughly
  KEEP: 10000, SLOT: 1000, // aUEC for one piece of gear, from which it is worth keeping, or a slot in the backpack
};
const HOME = 'Stanton'; // where everybody starts

const MOST = 1e9; // SCU, pieces or aUEC. More than that is a slip
/** An amount as somebody typed it, or as another part hands it on: a number from nothing to MOST, also as text. For everything else null, as for nothing said: then the player's own counts, where they have one. */
const amount = (x) => { const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() ? Number(x) : NaN; return n >= 0 && n <= MOST ? n : null; };

/** Days since a report, null without a date. Never below zero, the clock of this PC may be behind. */
const days = (o, now) => (o.updatedAt == null ? null : Math.max(0, (now - o.updatedAt) / DAY));
const age = (o, now) => days(o, now) ?? R.LOST.days;
const minutes = (flight) => (flight?.seconds == null ? R.LOST.minutes : flight.seconds / 60);
const jumps = (flight) => (flight ? flight.jumps ?? 0 : R.LOST.jumps);
/** Tunnels on the way to an offer. Where nobody knows the way, the shops of the own star system lie behind none. */
const tunnels = (o, system) => (!o.flight && system && o.system === system ? 0 : jumps(o.flight));
/** The map has one spot for all places on the ground of a planet, so no seconds of flight do not mean the same place. A flight that knows better says so. */
const isHere = (flight) => flight?.here ?? (flight?.seconds === 0 && !flight.jumps);
/** What the way to a shop counts beside its price, in aUEC. */
const wayCost = (flight) => (isHere(flight) ? 0 : R.LEAVE + minutes(flight) * R.MINUTE + jumps(flight) * R.TUNNEL);
const PADS = ['XS', 'S', 'M', 'L', 'XL']; // landing pads, the smallest first
/** Is one of the pads that players reported ("S,M") large enough for the ship? Where nobody named any, or the ship is not known, nothing speaks against it. */
const landsOn = (pads, pad) => !pad || !pads || pads.split(',').some((size) => PADS.indexOf(size) >= PADS.indexOf(pad));
/** Is it on the shelf there, by a report that still counts? */
const sells = (o) => !o.old && o.stock !== 0 && o.stockCode !== EMPTY;
/** On these two moons a player without heat gear dies on the way from the ship to the counter. */
const hot = (o) => /(?:^|, )(?:Aberdeen|Arial)(?:,|$)/.test(o?.place ?? '');

const inShort = (place) => String(place ?? '').split(', ')[0]
  .replace(/^([A-Z]{3}-L\d)\b.*/, '$1').replace(/^People's Service Station /, 'PSS ')
  .replace(/^(?:Shubin Mining Facility|Reclamation & Disposal) /, '').replace(/^ArcCorp (?=Mining Area)/, '')
  .replace(/^(Rayari \w+) Research Outpost$/, '$1').replace(/ (?:Salvage Center|Breaker Yard)$/, '')
  .replace(/ Service Station$/, ' Service');
const names = new Map(); // a hundred places stand in 28,000 offers
/** The name every pilot uses: "ARC-L4 Faint Glen Station, ArcCorp" is ARC-L4. */
const short = (place) => { if (!names.has(place)) names.set(place, inShort(place)); return names.get(place); };

/** The reports that may answer. Selling: not where the shop is full. Buying: not where the shelf is empty. `keep`: only those of this star system, but a fresh one from anywhere makes a stale one there step back. */
function counted(offers, { side = 'sell', now, keep = null }) {
  const open = offers.filter(side === 'sell' ? (o) => !o.old && o.stockCode !== FULL : sells);
  const counts = open.some((o) => age(o, now) <= R.FRESH) ? open.filter((o) => age(o, now) <= R.STALE) : open;
  return keep ? counts.filter((o) => o.system === keep) : counts;
}

/** Which goes first at the same price or the same sum. `watched` tells where security was reported, and counts for illegal goods only. The offers carry their `flight`. */
function tie(now, watched = () => false, system = null) {
  const effort = (o) => Math.round(minutes(o.flight)) + Math.floor(age(o, now));
  return (a, b) => !!watched(a) - !!watched(b) || hot(a) - hot(b) || tunnels(a, system) - tunnels(b, system) || effort(a) - effort(b) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
}

/** An offer as it stands in an answer. `tight`: every pad reported there is too small for the ship. */
function told(o, { now, flight, lands }) {
  const f = flight?.(o) ?? null;
  const seconds = f?.seconds ?? null;
  return {
    ...o, flight: f && { seconds, minutes: seconds && Math.max(1, Math.round(seconds / 60)), jumps: f.jumps ?? 0, here: isHere(f) }, minutes: seconds == null ? null : seconds / 60, jumps: f && (f.jumps ?? 0),
    here: isHere(f), days: o.updatedAt == null ? null : Math.floor(days(o, now)), short: short(o.place || o.shop), tight: !lands(o),
  };
}

/**
 * Where to sell: the highest price, and one behind a jump tunnel only when it is clearly better. Null when no report counts.
 * `beyond` is the dearer one behind a tunnel that lost, `without` the best one without a tunnel when that lost, `small` the one that would be the answer if the ship found a pad there.
 * Where nobody knows the way to a shop, or without `flight` where the player is, every other star system than `system` lies behind a tunnel. With `keep` only the shops of that star system answer.
 * For an amount the sum decides in place of the price: `valued(offers)` gives what each place brings for it (data/stops.js), with `sum` null where they take none of it. Such a place answers only when nobody takes any.
 */
function best(offers, { now, flight = null, watched, lands = () => true, system = null, keep = null, valued = (list) => list }) {
  const behind = (o) => tunnels(o, system || HOME) > 0;
  const gain = (o) => o.sum ?? o.price;
  const top = (list) => { const most = Math.max(...list.map(gain)); return list.filter((o) => gain(o) === most).sort(tie(now, watched, system || HOME))[0] ?? null; };
  function ask(may) {
    function among(list) {
      const rows = valued(counted(list, { now, keep })).filter(may).map((o) => told(o, { now, flight, lands }));
      const [near, far] = [top(rows.filter((o) => !behind(o))), top(rows.filter(behind))];
      if (!near || !far) return near || far ? { offer: near ?? far, beyond: null, without: null } : null;
      return gain(far) > gain(near) * R.CLEARLY ? { offer: far, beyond: null, without: near } : { offer: near, beyond: gain(far) > gain(near) ? far : null, without: null };
    }
    const any = among(offers);
    const own = any && (offers.every(lands) ? any : among(offers.filter(lands)));
    return own ? { ...own, small: any.offer.tight ? any.offer : null } : any && { ...any, small: null }; // nobody else buys it: the page names the place, with the warning
  }
  return ask((o) => o.sum !== null) ?? ask(() => true);
}

/**
 * Every shop for a thing, the answer first. What counts is the sum for all pieces plus what the way, the tunnel and the age are worth.
 * With `scu` it is cargo, which comes in whole boxes. Shops that are sold out or known from old reports only stand here when there is no other, and those the ship cannot land at stand last.
 */
function ranked(offers, { count = 1, scu = null, now, flight = null, system = null, lands = () => true }) {
  const load = (o) => { if (scu == null) return null; const box = o.boxes?.[0] ?? 1; return Math.ceil(scu / box - 1e-9) * box; };
  let list = offers.some(sells) ? offers.filter(sells) : [...offers];
  const reachable = list.some(lands);
  const rather = (test) => { const left = list.filter(test); if (left.some((o) => !reachable || lands(o))) list = left; };
  const far = flight && list.some((o) => flight(o)); // from a belt that is on no map no way is known
  if (!far) rather((o) => o.system === (system || HOME));
  if (scu != null) rather((o) => o.stock == null || o.stock >= load(o));
  return list.map((o) => {
    const row = told(o, { now, flight, lands });
    const cost = (load(o) ?? count) * o.price;
    return { ...row, cost, load: load(o), total: cost + (far ? wayCost(row.flight) - (jumps(row.flight) - tunnels(row, system || HOME)) * R.TUNNEL : 0) + age(o, now) * R.AGE };
  }).sort((a, b) => a.tight - b.tight || a.total - b.total || (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}
/** Where to buy or rent, or null when nobody sells it. `small` is the shop that would be the answer if the ship found a pad there. */
function pick(offers, o) {
  const [first, ...others] = ranked(offers, o);
  const small = others.find((x) => x.tight);
  return first ? { ...first, small: !first.tight && small?.total < first.total ? small : null } : null;
}
/** Two facts beside the answer: the lowest price and the shortest way. Of equal ones the shop that `pick` would take, so that no second shop with the same price is named. */
const cheapest = (offers, o) => ranked(offers, o).sort((a, b) => a.tight - b.tight || a.price - b.price || a.total - b.total)[0] ?? null;
const nearest = (offers, o) => ranked(offers, o).sort((a, b) => a.tight - b.tight || tunnels(a, o.system || HOME) - tunnels(b, o.system || HOME) || minutes(a.flight) - minutes(b.flight) || a.price - b.price || a.total - b.total)[0] ?? null;

// --- What a price means ---

/** What this place paid or asked on average before, as soon as that differs enough to be worth a word. */
function usual(o) {
  const before = o?.usual;
  if (!(before > 0) || Math.abs(o.price - before) / before < R.NOTE) return null;
  return { usual: Math.round(before), way: o.price > before ? 'high' : 'low' };
}
/** The few places that pay three times the usual price, or three times the next lower one, and the most that the others pay. */
function lone(offers, { usualSell = null, ...o }) {
  const price = best(offers, o)?.offer.price;
  const all = price ? counted(offers, o) : [];
  const most = (list) => Math.max(0, ...list.map((x) => x.price)) || null;
  if (![usualSell, most(all.filter((x) => x.price < price))].some((other) => other && price >= R.LONE * other)) return null;
  return { places: [...new Set(all.filter((x) => x.price > price / R.LONE).map((x) => short(x.place || x.shop)))], others: most(all.filter((x) => x.price <= price / R.LONE)) };
}

// --- What kind of thing it is ---

const RAW = /\s*\((?:raw|ore|r)\)$|^raw /i;
const TOOLS = new Set(['Cambio SRT', 'MaxLift Tractor Beam', 'Pyro RYT Multi-Tool', 'APX Fire Extinguisher', 'XDL Monocular Rangefinder']); // UEX files these under personal weapons
const KINDS = {
  part: ['Ship gun', 'Turret', 'Missile rack', 'Missile', 'Bomb rack', 'Bomb', 'Shield', 'Power plant', 'Cooler', 'Quantum drive', 'Radar', 'Mining laser', 'Mining module', 'Salvage head', 'Scraper module', 'Tractor beam', 'EMP', 'Quantum enforcement', 'Life support', 'Jump module', 'Ship module', 'External fuel tank', 'Docking collar', 'Flight blade'],
  weapon: ['Personal weapon', 'Weapon attachment', 'Magazine', 'Knife', 'Grenade or flare'],
  tool: ['Handheld tool', 'Hacking tool', 'Gadget'],
  armor: ['Helmet', 'Torso armor', 'Arm armor', 'Leg armor', 'Undersuit', 'Backpack', 'Jacket', 'Shirt', 'Legwear', 'Footwear', 'Gloves', 'Hat', 'Glasses'],
  supply: ['Food', 'Drink', 'Medical item', 'Consumable'],
};
const BY_LABEL = new Map(Object.entries(KINDS).flatMap(([kind, labels]) => labels.map((label) => [label, kind])));
/** raw, refined, gem, cargo, part, weapon, tool, armor, supply or other. `what` is what the screens call it, `refined` the names in small letters that also exist as raw ore. */
function kindOf(e, what, refined = new Set()) {
  if (e.kind === 'commodity') return RAW.test(e.name) ? 'raw' : refined.has(e.name.toLowerCase()) ? 'refined' : e.piece > 0 && e.piece < 0.01 ? 'gem' : 'cargo';
  return TOOLS.has(e.name) ? 'tool' : BY_LABEL.get(what) ?? 'other';
}

/** Is a find worth carrying home? For gear only, by what a shop pays for one piece. */
const band = (e, price) => (e?.kind !== 'item' || !(price > 0) ? null : price >= R.KEEP ? 'keep' : price >= R.SLOT ? 'slot' : 'leave');

/** What to do with a thing: the first of these that is true. */
const ADVICE = [
  ['goal', (f) => f.goal], ['fits', (f) => f.fits?.ok && f.fits.better], ['refine', (f) => f.refine && R.YIELD * f.refine.refined > f.refine.raw], ['sell', (f) => f.best],
  ['old', (f) => f.reports > 0], ['wikelo', (f) => f.wanted > 0], ['craft', (f) => f.uses > 0], ['buy', (f) => f.shops > 0],
];
/** `goal` needs it, `fits: { ok, better }` the ship, `refine: { refined, raw }` prices for one SCU, `best` the answer of best(), and how many `reports` of buyers, trades that `wanted` it, blueprints that `uses` it and `shops` there are. */
const verdict = (facts = {}) => ADVICE.find(([, holds]) => holds(facts))?.[0] ?? 'none';

module.exports = { R, DAY, MOST, EMPTY, FULL, HOME, RAW, amount, days, hot, short, wayCost, landsOn, sells, counted, tie, best, ranked, pick, cheapest, nearest, usual, lone, kindOf, band, verdict };
