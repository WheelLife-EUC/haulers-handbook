'use strict';
// "I have all this in my hold, where do I sell it?" Cargo counts in SCU and gear in pieces, otherwise the two are the same here.
const { R, HOME, FULL, counted, tie, hot } = require('./worth');
const { SIZES, above, wholeBoxes, asOne } = require('./trade');

const ENOUGH = 0.9; // of what an illegal thing would bring, for a place where nobody looks for it

const keyOf = (o) => `${o.system}|${o.place || o.shop}`;
const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
const brief = ({ id, name, kind, illegal }) => ({ id, name, kind, illegal });

/** The hold as the catalog knows it, each thing once, with the sell offers that count by place, the best first. Only the offers that pass `where` are looked at. `keep` as in worth.js. */
function read(catalog, hold, { where = () => true, keep = null, now, lands = () => true }) {
  const lines = new Map();
  for (const x of Array.isArray(hold) ? hold : []) {
    const e = catalog.byId.get(x?.id);
    const given = above(x?.scu ?? x?.amount);
    const amount = e?.kind === 'commodity' ? given : Math.floor(given); // gear comes in whole pieces
    if (!e || !amount) continue;
    const known = lines.get(e.id);
    if (known) { known.amount += amount; continue; }
    const all = e.sell.filter(where);
    const sell = keep ? all.filter((o) => o.system === keep) : all;
    const counts = all.every(lands) ? counted(all, { now, keep }) : [...counted(all.filter(lands), { now, keep }), ...counted(all, { now, keep }).filter((o) => !lands(o))]; // a place with too small pads makes no report step back
    lines.set(e.id, { id: e.id, name: e.name, kind: e.kind, illegal: !!e.illegal, amount, sell, all: Map.groupBy(sell, keyOf), at: Map.groupBy([...counts].sort((a, b) => b.price - a.price), keyOf) });
  }
  return [...lines.values()];
}

const smallest = ({ boxes }) => (boxes?.length ? Math.min(...boxes) : 1);
/** What a shop takes of an amount: no more than there is room for, in boxes it deals in. Parts of an SCU go where the smallest box goes. */
const taken = (amount, o) => { const most = Math.min(amount, o.demand ?? Infinity); return smallest(o) > 1 ? wholeBoxes(Math.floor(most), o.boxes) : most; };
/** What these shops take of an amount, one after the other, and what is left of it then. */
function fill(amount, offers) {
  const at = [];
  let rest = amount;
  for (const offer of offers) {
    const part = taken(rest, offer);
    if (part > 0) at.push({ amount: part, offer });
    rest -= part;
  }
  return { at, rest };
}
/** Why something stays in the hold: these shops have no more room or take larger boxes only, are full, the reports are too old to count, or there are none. */
function whyNot(all, counts, amount) {
  if (counts.length) return counts.some((o) => o.demand != null && o.demand < amount) ? 'room' : 'boxes';
  return all.some((o) => !o.old && o.stockCode === FULL) ? 'full' : all.length ? 'old' : 'no';
}
/** The same with `least`, the smallest box that these shops take, when that is what keeps it in the hold. */
const reasonOf = (all, counts, amount) => { const why = whyNot(all, counts, amount); return { why, least: why === 'boxes' ? Math.min(...counts.map(smallest)) : null }; };

/**
 * What each place of these offers brings for an amount: the dearest shop there that takes any of it, with the `sum` that all shops there pay for as much as they have room for (`sold`), and the `oldest` report behind it.
 * Where they take none of it `sum` is null, and `why` and `least` say the reason. The rule for the best price (worth.js) goes by it.
 */
function valued(offers, amount) {
  return [...Map.groupBy(offers, keyOf).values()].map((shops) => {
    const list = [...shops].sort((a, b) => b.price - a.price);
    const { at } = fill(amount, list);
    if (!at.length) return { ...list[0], sum: null, sold: 0, ...reasonOf([], list, amount), oldest: list[0].updatedAt };
    return { ...at[0].offer, sum: Math.round(sum(at, (x) => x.amount * x.offer.price)), sold: sum(at, (x) => x.amount), why: null, least: null, oldest: Math.min(...at.map((x) => x.offer.updatedAt)) };
  });
}

/** The last report there is, of two from the same moment the dearer one. */
const newest = (offers) => [...offers].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0) || b.price - a.price)[0] ?? null;

/** What the hold brings at these places together. Each thing goes to the best price first, and only as much as there is room for. */
function visit(lines, keys) {
  const sold = [];
  const left = [];
  for (const line of lines) {
    const offers = keys.length === 1 ? line.at.get(keys[0]) ?? [] : keys.flatMap((k) => line.at.get(k) ?? []).sort((a, b) => b.price - a.price);
    const { at, rest } = fill(line.amount, offers);
    if (at.length) sold.push({ line, at });
    if (rest > 0) left.push({ ...brief(line), amount: rest, ...reasonOf(keys.flatMap((k) => line.all.get(k) ?? []), offers, line.amount) });
  }
  return { sold, left };
}

const isAt = (key) => (o) => keyOf(o) === key;
/** The part of the sales that falls to one place, or all of them. */
function tally(sold, there = () => true) {
  const parts = sold.map(({ line, at }) => ({ line, at: at.filter((x) => there(x.offer)) })).filter((s) => s.at.length)
    .map(({ line, at }) => ({ ...brief(line), amount: sum(at, (x) => x.amount), pay: Math.round(sum(at, (x) => x.amount * x.offer.price)), at }));
  return { pay: sum(parts, (s) => s.pay), oldest: Math.min(...parts.flatMap((s) => s.at.map((x) => x.offer.updatedAt))), sold: parts.sort((a, b) => b.pay - a.pay) };
}
/** The largest box a place takes of what is sold there, as soon as a larger one could be in the hold. `box` is the largest the ship takes. */
function boxesAt(sold, box) {
  const limits = sold.filter((s) => s.kind === 'commodity').flatMap((s) => s.at.map(({ amount, offer }) => ({ amount, most: Math.max(0, ...(offer.boxes ?? [])) })))
    .filter(({ amount, most }) => most && SIZES.some((size) => size > most && size <= Math.min(amount, box ?? Infinity))).map((x) => x.most);
  return limits.length ? Math.min(...limits) : null;
}

/**
 * Where to sell a mixed hold: every place with what it pays in all, best first, and of equal sums the one that is easier to reach and reported later; `single`, the one that is the answer alone; and `pair`, two stops, when they pay clearly more.
 * `second` is the best pair that pays more than `single`, but not clearly. `watched` are the stops of the answer with security reported while something illegal is
 * still on board, and `safer` the order that gets rid of it first. `boxes` is the largest box that every stop of the answer takes, when a larger one could be on board.
 *
 * `system` leaves out the other star systems, and an older report counts as long as nothing newer is known there. `keep` is stricter: a report there has to count beside those from everywhere.
 * `hold` is a list of { id, scu }, where scu is the number of pieces for gear. `trip(from, to)` gives the flight between two places, if there is a map. `lands(offer)` says whether
 * the ship finds a pad there, `watched(offer)` whether security was reported, `fine(thing, offer)` what it costs to be caught with that much of it, `box` the largest box of the ship.
 */
function sellAll(catalog, hold, { system = null, keep = null, from = null, trip = null, now = Date.now(), home = HOME, lands = () => true, watched = () => false, fine = () => null, box = null } = {}) {
  const lines = read(catalog, hold, { where: (o) => !system || o.system === system, keep, now, lands });
  const flight = (a, b) => (a && trip?.(a, b)) || null;
  const nearer = (a, b) => (a.flight && b.flight ? a.flight.jumps - b.flight.jumps || a.flight.distance - b.flight.distance : 0);
  const illegal = lines.some((l) => l.illegal);

  const places = new Map(lines.flatMap((l) => [...l.at.values()].flat()).map((o) => [keyOf(o), { place: o.place || o.shop, system: o.system, placeId: o.placeId ?? null }]));
  const rows = [...places].map(([key, p]) => { const { sold, left } = visit(lines, [key]); const t = tally(sold); return { key, ...p, ...t, left, flight: flight(from, p), tight: !lands(p), boxes: boxesAt(t.sold, box) }; }).filter((r) => r.pay > 0);
  /** Between equal sums the same decides as between equal prices. */
  const order = tie(now, illegal ? (x) => x.stops.some(watched) : undefined, from?.system ?? home);
  const effort = ({ stops, oldest, legs }) => ({ stops, place: (stops.find(hot) ?? stops[0]).place, system: stops.every((s) => s.system === stops[0].system) ? stops[0].system : null, flight: from && legs.some(Boolean) ? asOne(legs) : null, updatedAt: oldest });
  const alone = (r) => effort({ stops: [r], oldest: r.oldest, legs: [r.flight] });
  rows.sort((a, b) => b.pay - a.pay || order(alone(a), alone(b)) || a.place.localeCompare(b.place));

  // --- The answer ---
  const tunnel = (r) => (r.flight ? r.flight.jumps > 0 : r.system !== (from?.system ?? home));
  const top = (list) => list.filter((r) => r.pay === list[0].pay).sort((a, b) => order(alone(a), alone(b)))[0] ?? null;
  /** One place through a tunnel is the answer only when it pays clearly more than the best one without. */
  function one(list) {
    const [near, far] = [top(list.filter((r) => !tunnel(r))), top(list.filter(tunnel))];
    return near && !(far?.pay > near.pay * R.CLEARLY) ? near : far;
  }
  const reach = rows.filter((r) => !r.tight);
  const single = one(reach) ?? one(rows); // a place with too small pads only when nobody else buys any of it

  /** The two stops that bring the most. A tunnel between them, or one that `single` does without, has to bring a tenth more again. */
  function two() {
    let best = null;
    for (const [i, a] of reach.entries()) {
      for (const b of reach.slice(i + 1)) {
        if (a.pay + b.pay < (best?.worth ?? single.pay)) break; // two places never pay more together than one by one, and the rest pays even less
        const stops = nearer(a, b) > 0 ? [b, a] : [a, b];
        const both = visit(lines, stops.map((r) => r.key));
        const { pay, oldest } = tally(both.sold);
        const worth = a.system === b.system && (tunnel(single) || !tunnel(a)) ? pay : pay / R.CLEARLY;
        if (worth <= single.pay || worth < best?.worth) continue;
        const found = { worth, pay, oldest, ...both, stops };
        const way = (p) => effort({ ...p, legs: [p.stops[0].flight, flight(...p.stops)] });
        if (!best || worth > best.worth || order(way(found), way(best)) < 0) best = found;
      }
    }
    return best;
  }
  /** Stops one after the other, each with its part of the sales and the flight from the one before. */
  const chain = (stops) => stops.map(({ key, place, placeId, system: s, flight: f, sold }, i) => ({ place, placeId, system: s, ...tally(sold, isAt(key)), flight: i ? flight(stops[i - 1], { place, system: s }) : f }))
    .map((s) => ({ ...s, boxes: boxesAt(s.sold, box) }));
  const found = single && !single.tight ? two() : null;
  let both = null;
  if (found) {
    const { worth, pay, oldest, left, sold, stops } = found;
    const parts = stops.map((r) => ({ ...r, sold })).sort((a, b) => nearer(a, b) || tally(sold, isAt(b.key)).pay - tally(sold, isAt(a.key)).pay);
    both = { worth, answer: { pay, oldest, left, extra: pay - single.pay, stops: chain(parts) }, parts };
  }
  const clearly = !!both && both.worth > single.pay * R.CLEARLY;
  const pair = clearly ? both.answer : null;

  // --- Something illegal on board ---
  const plan = pair ? both.parts : single ? [{ ...single, sold: visit(lines, [single.key]).sold }] : [];
  const soldBy = (i, id) => sum(plan.slice(0, i), (r) => sum(r.sold.filter((s) => s.line.id === id).flatMap((s) => s.at).filter((x) => keyOf(x.offer) === r.key), (x) => x.amount));
  const seen = plan.flatMap((stop, i) => (watched(stop) ? lines.flatMap((l) => {
    const aboard = l.amount - soldBy(i, l.id);
    const cost = aboard > 0 ? fine({ ...brief(l), amount: aboard }, stop) : null;
    return cost || (aboard > 0 && l.illegal) ? [{ stop: stop.place, system: stop.system, id: l.id, name: l.name, amount: aboard, fine: cost?.fine ?? null, land: cost?.land ?? null, over: cost?.over ?? null }] : [];
  }) : []));

  /** The same plan with the illegal things sold first, at the best place near by where no security was reported. */
  function safer() {
    const ids = new Set(seen.map((x) => x.id));
    const hidden = lines.filter((l) => ids.has(l.id));
    const parts = plan.map((r) => tally(r.sold, isAt(r.key)).sold.filter((s) => ids.has(s.id)));
    const before = sum(parts.flat(), (s) => s.pay);
    const quiet = reach.filter((r) => !watched(r) && !tunnel(r)).map((r) => ({ ...r, ...tally(visit(hidden, [r.key]).sold) })).filter((r) => r.pay > 0 && r.pay >= ENOUGH * before).sort((a, b) => b.pay - a.pay);
    const first = quiet.length ? top(quiet) : null;
    if (!first) return null;
    const rest = plan.map((r) => ({ ...r, sold: r.sold.filter((s) => !ids.has(s.line.id)) }));
    const stops = [{ ...first, sold: [...visit(hidden, [first.key]).sold, ...(rest.find((r) => r.key === first.key)?.sold ?? [])] }, ...rest.filter((r) => r.key !== first.key && tally(r.sold, isAt(r.key)).pay > 0)];
    const list = chain(stops);
    return { stops: list, pay: sum(list, (s) => s.pay) };
  }

  /** What no place takes any of, with the last report. Where it is only too little for a box, or there is no room, that is the shop with the smallest box, and of those the dearest. */
  const unsold = (l) => {
    const counts = [...l.at.values()].flat().sort((a, b) => smallest(a) - smallest(b) || b.price - a.price);
    return counts.some((o) => taken(l.amount, o) > 0) ? [] : [{ ...brief(l), amount: l.amount, ...reasonOf(l.sell, counts, l.amount), offer: counts[0] ?? newest(l.sell) }];
  };
  const answer = pair?.stops ?? (single ? [single] : []);
  const limits = answer.map((s) => s.boxes).filter(Boolean);
  const plain = ({ key, ...r }) => r;
  return {
    rows: rows.map(plain), single: single && plain(single), pair, second: both && !clearly ? both.answer : null, watched: seen, safer: seen.length ? safer() : null, boxes: limits.length ? Math.min(...limits) : null,
    nowhere: lines.flatMap(unsold),
  };
}

/**
 * What a hold brings at places that somebody has chosen, each thing first where it brings the most: `parts` in the order of the places, and what is `left` with the last report about it.
 * Each place is a test for its offers. No other reports are looked at, so an older one from there counts as long as nothing newer is known there.
 */
function sellAt(catalog, hold, places, { now = Date.now() } = {}) {
  const lines = read(catalog, hold, { where: (o) => places.some((there) => there(o)), now });
  const { sold, left } = visit(lines, [...new Set(lines.flatMap((l) => [...l.all.keys()]))]);
  const mine = (i) => (o) => places.findIndex((there) => there(o)) === i;
  return { parts: places.map((_, i) => tally(sold, mine(i)).sold), left: left.map((l) => ({ ...l, offer: newest(lines.find((x) => x.id === l.id).sell) })) };
}

module.exports = { sellAll, sellAt, valued, taken, whyNot, reasonOf, newest, boxesAt };
