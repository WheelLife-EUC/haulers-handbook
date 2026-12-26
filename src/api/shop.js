'use strict';
// ctx.shop: the one rule for every price (data/worth.js) with everything filled in that it asks for: the clock, the flights from where the player is,
// the ship that has to find a pad there, and the star system of home as long as nobody knows the place. No other part may choose a shop by itself.
//
// x  a thing of the catalog, or a list of its offers. With a thing the side, the amount and the look at security for illegal goods come by themselves.
// o  { from, shipId, only, amount, count, scu, illegal, rent }, or nothing. Everything in it may be left out:
//      from     where the player is: text, an offer, or { place, system }. Else what ctx.shop.from() says
//      shipId   the ship that flies there and has to land. Else the one in the settings
//      only     a star system. Shops outside of it are left out
//      keep     the same for "Guide me", as guide() hands it on: only shops there with a report that counts beside all others
//      amount   SCU when x is cargo, else pieces. For a list say it outright: scu, or count. best() then goes by the sum for all of it, as far as there is room, and its offers carry `sum`, `sold`, `why`, `least` and `oldest` as valued() of data/stops.js has them
//      illegal  at the same price a place without reported security goes first
//      rent     pick() and its like look at who rents a thing out
//
// Offer in an answer = the report + { flight: { seconds, minutes, jumps, here } | null, minutes, jumps, here, days, short, tight }
//      flight   null: nobody knows the way, or where the player is. seconds 0 without `here`: on the same planet or moon, the map knows no more
//      minutes  not rounded, null when not known. flight.minutes is the whole number for a page
//      tight    every pad reported there is too small for the ship. Only in lists, or when nobody else buys or sells the thing
//
// ctx.shop.best(x, o)     where to sell  → { offer, beyond, without, small } | null
//                           beyond   pays more, but lies behind a jump tunnel and is not a tenth better | null
//                           without  the best one without a tunnel, when the answer lies behind one | null
//                           small    would be the answer, but its pads are too small for the ship | null
//          pick(x, o)     where to buy or rent → Offer + { cost, load, total, small } | null. cost is the sum for all, load the SCU in whole boxes (null for things).
//                           `old: true` or a sold-out shop (sells(offer) false) only when there is no other
//          ranked(x, o)   all shops in the order of pick(), [Offer + { cost, load, total }]. Those with too small pads stand last
//          cheapest(x, o), nearest(x, o)   the two facts beside the answer, like pick() without `small`
//          counted(x, { side: 'sell' | 'buy' })   the reports that may answer
//          lone(x, o)     { places: [short names], others } | null, when only a few places pay that much
//          tie({ illegal })   order for equal prices or sums. The offers must carry their `flight`
//          answers(x, ['pick', 'nearest'], o)   some of the answers above as "Guide me" has them → [[Offer, Offer], guided]. o also takes `guided`: true or false instead of the switch, false is "Look everywhere".
//                           guided   the name of the own star system when the first of these answers is another one there than for all together, else null
//          guide(o, ask, named, good)   the same for any answer: ask(keep) makes it, named(answer) lists the shops in it → [answer, guided]. good(answer): can one go by it? Else: does the ship find a pad at the first one, and does it take any of the amount
//          nearby({ guided, from })   the star system that answers alone while "Guide me" is on: where the player is, else where they live | null
//          from(f)        → { place, system, around, placeId } | null. No f: where the game sees the player, else what they said. `around`: only a planet or moon is known
//          flight(to, { from, shipId })   → { seconds, minutes, jumps, here } | null, kept. ctx.travel.flight() has the legs
//          home()         the star system that counts while the place is not known
//          foot({ place, unit })  the way on foot to where a job there wants its goods: { spot, name, how } | null
//          place(offer)   the place in ctx.m.places (pads, monitored, armistice, services) | null. Also of { place, system } alone, however the name is written: "ARC-L4", "Area18"
//          lands(offer, shipId), watched(offer)   true or false
//          kindOf(thing)  raw, refined, gem, cargo, part, weapon, tool, armor, supply, other
//          legalOnly(v)   v when it is true or false, else the setting. allowed(thing, v): may it be suggested?
//          R, short(place), usual(offer), hot(offer), band(thing, price), verdict(facts), sells(offer), wayCost(flight), landsOn(pads, pad)   as in data/worth.js
const rule = require('../data/worth');
const { valued } = require('../data/stops');
const { above } = require('../data/trade');
const { whatIs } = require('../data/labels');
const { norm } = require('../data/text');
const { question } = require('../data/search');
const { wayOfJob } = require('../data/inside');
const { createFinder, inFull } = require('../data/places');
const { options } = require('./shape');

module.exports = (ctx) => {
  let made = { of: null };
  /** What comes out of the data alone, once for each copy of it. */
  function data() {
    if (made.of === ctx.m) return made;
    const { places, raw, catalog, areas } = ctx.m;
    const first = (list, key) => { const all = new Map(); for (const x of list) if (!all.has(key(x))) all.set(key(x), x); return all; };
    const raws = catalog.list.filter((e) => e.kind === 'commodity' && rule.RAW.test(e.name));
    return (made = {
      of: ctx.m, find: createFinder(places), ids: new Map(places.map((p) => [p.id, p])), names: first(places, (p) => `${p.system}|${p.name}`), alone: first(places, (p) => p.name),
      bodies: first((raw.gameMap?.places ?? []).filter((p) => p.body), (p) => norm(p.name)), refined: new Set(raws.map((e) => e.name.replace(rule.RAW, '').toLowerCase())), ways: new Map(),
      rocks: new Set(areas?.flatMap((a) => [a.name, ...a.places])),
    });
  }
  const chosen = () => ctx.settings.get().shipId;

  // --- Where things are ---
  /** The place behind an offer. Without its id the name decides, as everywhere else in the helper. */
  function listed(o) {
    const { ids, names, alone } = data();
    const [name] = String(o?.place ?? '').split(', ');
    return ids.get(o?.placeId) ?? (o?.system ? names.get(`${o.system}|${name}`) : alone.get(name)) ?? null;
  }
  /** The same for any name, however it is written: "ARC-L4", "Area18". Only what the mining areas call a point stays that point: "ARC L4" are the rocks around the station, and nobody lands there to mine. */
  const place = (o) => listed(o) ?? (o?.place && typeof o.place === 'string' && !data().rocks.has(o.place) ? data().find({ place: o.place, system: o.system ?? null }, home()) : null);
  /** The way on foot to where a job in this place wants its goods (inside.js). By the name the game says first, then by the place that is meant. */
  const foot = ({ place: name, unit }) => wayOfJob({ place: name, unit }) ?? (name ? wayOfJob({ place: place({ place: name }), unit }) : null);
  function spot({ place: text, system = null, placeId = null, around = false }) {
    const p = around ? null : place({ place: text, system, placeId });
    if (p) return { place: text.startsWith(`${p.name}, `) ? text : inFull(p), system: system ?? p.system, around: false, placeId: p.id };
    const body = data().bodies.get(norm(text.split(', ').at(-1)));
    return { place: text, system: system ?? body?.system ?? null, around: around || (!!body && !text.includes(', ')), placeId: null };
  }
  function from(f = null) {
    const asked = question(typeof f === 'string' ? f : typeof f?.place === 'string' ? f.place : '');
    if (asked) return spot({ ...(typeof f === 'object' && f), place: asked });
    const seen = ctx.game?.here();
    const said = ctx.settings.get().at;
    if (seen?.live && seen.at) return spot({ place: seen.at, system: seen.system, around: seen.around });
    return said?.place ? spot(said) : null;
  }
  const home = () => { const city = ctx.coach?.player().home; return (city && listed({ place: city })?.system) || rule.HOME; };
  const watched = (o) => !!place(o)?.monitored;
  const lands = (o, shipId = chosen()) => rule.landsOn(place(o)?.pads, ctx.m.catalog.byId.get(shipId)?.pad);

  /** The flights of one ship from one place, each worked out once. */
  function waysFrom(at, shipId) {
    const { ways } = data();
    const key = [shipId, at.system, at.place].join('|');
    if (!ways.has(key)) ways.set(key, new Map());
    const known = ways.get(key);
    const same = (to) => !at.around && at.system === to.system && (at.place === to.place || (!!at.placeId && at.placeId === (to.placeId ?? place(to)?.id)));
    function way(to) {
      if (same(to)) return { seconds: 0, minutes: 0, jumps: 0, here: true };
      const f = ctx.travel.flight({ place: at.place, system: at.system }, { place: to.place, system: to.system }, shipId);
      return f && { seconds: f.seconds, minutes: f.minutes, jumps: f.jumps, here: false };
    }
    return (to) => { const there = `${to.system}|${to.place}`; if (!known.has(there)) known.set(there, way(to)); return known.get(there); };
  }
  function flight(to, o) {
    const { from: f, shipId = chosen() } = options(o);
    const at = to?.place ? from(f) : null;
    return at && waysFrom(at, shipId)(to);
  }

  // --- The rule ---
  const reports = (x, side) => (Array.isArray(x) ? x : x?.[side] ?? []);
  /** The offers that were asked for, and everything the rule needs to know. */
  function ready(x, side, o) {
    const { from: f, shipId = chosen(), only = null, keep = null, amount, count, scu, illegal = !!x?.illegal } = options(o);
    const at = from(f);
    const cargo = x?.kind === 'commodity';
    const there = (p) => (!only || p.system === only) && (!keep || side === 'sell' || (p.system === keep && rule.sells(p)));
    const many = side === 'sell' ? above(scu) ?? above(count) ?? above(amount) : null;
    return [reports(x, side).filter(there), {
      now: ctx.now(), keep, flight: at && waysFrom(at, shipId), system: at?.system ?? home(), lands: (p) => lands(p, shipId), watched: illegal ? watched : undefined, valued: many ? (list) => valued(list, many) : undefined,
      count: above(count) ?? (cargo ? null : above(amount)) ?? 1, scu: above(scu) ?? (cargo ? above(amount) : null),
    }];
  }
  const buying = (how) => (x, o) => how(...ready(x, options(o).rent ? 'rent' : 'buy', o));

  // --- Guide me ---
  function nearby(o) {
    const { guided, from: f } = options(o);
    return (typeof guided === 'boolean' ? guided : ctx.coach?.guides?.()) ? from(f)?.system ?? home() : null;
  }
  const nameOf = (o) => o && [o.system, o.place, o.shop, o.terminalId];
  /**
   * What ask() says for all star systems, or while "Guide me" is on for the own one alone: as long as somebody there counts, and not when only the others are any good.
   * Where both name the same shops the answer for all stands, with what lies beside it, and nobody has to be told why.
   */
  function guide(o, ask, named, good = (x) => { const [first] = named(x); return !first.tight && first.sum !== null; }) {
    const [keep, all] = [nearby(o), ask(null)];
    const own = keep && ask(keep);
    const [here, there] = [own, all].map((x) => (x ? named(x) : []));
    const other = JSON.stringify(here.map(nameOf)) !== JSON.stringify(there.map(nameOf));
    return here[0] && other && (good(own) || !good(all)) ? [own, keep] : [all, null];
  }
  const answers = (x, which, o) => guide(o, (keep) => which.map((name) => ctx.shop[name](x, { ...options(o), keep })), ([a]) => [a?.offer !== undefined ? a.offer : a]);

  const legalOnly = (v) => (typeof v === 'boolean' ? v : ctx.settings.get().legalOnly !== false);
  const { R, short, usual, hot, band, verdict, sells, wayCost, landsOn } = rule;
  ctx.shop = {
    best: (x, o) => rule.best(...ready(x, 'sell', o)),
    lone: (x, o) => { const [offers, known] = ready(x, 'sell', o); return rule.lone(offers, { usualSell: x?.usualSell, ...known }); },
    pick: buying(rule.pick), ranked: buying(rule.ranked), cheapest: buying(rule.cheapest), nearest: buying(rule.nearest),
    counted: (x, o) => { const { side = 'sell', keep = null } = options(o); return rule.counted(reports(x, side), { side, keep, now: ctx.now() }); },
    nearby, guide, answers,
    tie: (o) => rule.tie(ctx.now(), options(o).illegal ? watched : undefined, from()?.system ?? home()),
    from, flight, home, place, foot, lands, watched, legalOnly, allowed: (e, v) => !e?.illegal || !legalOnly(v),
    kindOf: (e) => rule.kindOf(e, whatIs(e), data().refined),
    R, short, usual, hot, band, verdict, sells, wayCost, landsOn,
  };
  return { api: {}, hover: {} };
};
