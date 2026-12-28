'use strict';
// What a thing is worth, trade runs, selling a whole load, the way there, and prices over days.
const path = require('node:path');
const { createHash } = require('node:crypto');
const { ENDS, NEARLY, above, autoLoad, howMany, asOne, loadFor, waysOf, better, topWay, thinkTwice } = require('../data/trade');
const stops = require('../data/stops');
const { wayInside, waySpot, photoOf, planOf } = require('../data/inside');
const { counterOf, goSteps, landStep, beStep, rockStep, dealStep, loadStep, fetchStep, refineStep, jobSteps, headline, headlineOf, unsold, thingOf, oreWords, say, about, thingWords } = require('../data/travel');
const { wayWords } = require('../data/steps');
const { LISTS, stood, pricesOf, average, movedSince, againSince, whatCame, createHistory } = require('../data/history');
const { slimPast, joined, stockOf } = require('../data/past');
const { pool } = require('../data/http');
const { whatIs } = require('../data/labels');
const { RAW, amount: said } = require('../data/worth');
const { norm } = require('../data/text');
const { DEFAULTS } = require('../settings');
const { row, options, canSell, DAY } = require('./shape');

const NO_JUMP_MODULE = /^Aurora Mk I\b(?! LX)/; // "Most ships have the jump module this needs. The Aurora Mk I has none, except the LX." (data/coach/howto.json)
const GROUNDS = ['ArcCorp', 'Crusader', 'Hurston', 'microTech', 'UEE']; // each with a law of its own, and the common one for the rest of Stanton
const LANDS = { 'Crusader Industries': 'Crusader', 'Hurston Dynamics': 'Hurston', UEE: 'Stanton' }; // the law is named after the company, players name the planet
const LANDINGS = new Set(['Station', 'City', 'Outpost']); // kinds of places where a ship lands on a pad
const MARKS = 4; // places on the map around the player
const MONTH = 30; // days that the chart of old prices shows at first
const CASES = 5; // that many prices of the past are needed to say what comes after one like them
const MANY = 100; // and that many new reports to say how often a price stays

/** The same question about an offer is asked for thousands of ways, so its answer is kept as long as the offer lives. */
const once = (work) => { const known = new WeakMap(); return (o) => { if (!known.has(o)) known.set(o, work(o)); return known.get(o); }; };
/** A time in ms or a sum, which may be larger than any amount somebody types. */
const some = (x) => (Number.isFinite(x) && x > 0 ? x : null);

/** The way to the cargo area of a place. Where it leads by the marker of a job it is told for jobs only: goods of one's own have no marker. */
const cargoWay = (place) => { const w = waySpot(place, 'cargo'); return w?.how.some((x) => /marker of the job/i.test(x)) ? null : w; };

module.exports = (ctx) => {
  const entryOf = (id) => ctx.m.catalog.byId.get(id) ?? null;
  const shipOf = (id) => { const e = entryOf(id); return e?.kind === 'ship' ? e : null; };

  let made = { of: null };
  /** What comes out of the data alone, once for each copy of it. */
  function data() {
    if (made.of === ctx.m) return made;
    const { catalog, raw } = ctx.m;
    const byName = catalog.list.flatMap((e) => { const twin = e.kind === 'commodity' && RAW.test(e.name) ? catalog.find('commodity', e.name.replace(RAW, '')) : null; return twin && twin !== e ? [[e.id, twin.id]] : []; });
    const pairs = [...byName, ...ctx.m.ores.filter((x) => x.rawId && x.refinedId).map((x) => [x.rawId, x.refinedId])];
    return (made = {
      of: ctx.m, cargo: catalog.list.filter((e) => e.kind === 'commodity'), pads: new Map(),
      loads: new Set((raw.uexTerminals ?? []).filter((t) => t.is_auto_load).map((t) => t.id)), // where players saw the automatic loading
      photos: new Map((raw.uexTerminals ?? []).map((t) => [t.id, photoOf(t)])),
      ores: new Map(ctx.m.ores.filter((x) => x.rawId).map((x) => [x.rawId, x])), twins: new Map(pairs.flatMap(([a, b]) => [[a, b], [b, a]])), // raw ore and what is made of it
      banned: new Set((ctx.api.law?.() ?? []).flatMap((r) => (r.goods ?? []).map((g) => norm(g.name)))),
    });
  }
  function landsWith(shipId) {
    const { pads } = data();
    if (!pads.has(shipId)) pads.set(shipId, once((o) => ctx.shop.lands(o, shipId)));
    return pads.get(shipId);
  }

  // --- Where and with what ---
  const daysOf = (t) => (t == null ? null : Math.max(0, Math.floor((ctx.now() - t) / DAY)));
  /** An offer as it stands in an answer: with the flight there, its age, its short name, and what players reported about the place. */
  function seen(o, { at, shipId }) {
    const flight = ctx.shop.flight(o, { from: at, shipId });
    const p = ctx.shop.place(o);
    return {
      ...o, flight, minutes: flight?.seconds == null ? null : flight.seconds / 60, jumps: flight?.jumps ?? null, here: !!flight?.here, days: daysOf(o.updatedAt),
      short: ctx.shop.short(o.place || o.shop), tight: !ctx.shop.lands(o, shipId), there: p && { id: p.id, kind: p.kind, armistice: p.armistice, monitored: p.monitored, faction: p.faction, pads: p.pads },
    };
  }
  /** One end of a run. `around` is the planet whose moon it is on, which stands behind it in the picture of the two worlds. */
  function endAt(o, { with: { from: at }, shipId }) {
    const p = ctx.shop.place(o);
    const { planet, moon } = p ? ctx.orbit(p) : {};
    return { ...seen(o, { at, shipId }), around: (moon && planet) || null };
  }
  const spotOf = (o) => ctx.shop.place(o)?.id ?? `${o.system}|${o.place}`;
  const samePlace = (o) => { const spot = spotOf(o); return (x) => spotOf(x) === spot; };
  /** Is a shop at this start: a place, or the planet or moon it is around? The start may have been chosen when the lists wrote it another way. */
  function startsAt(start) {
    const { place, system = null } = typeof start === 'string' ? { place: start } : options(start);
    if (typeof place !== 'string' || !place) return start ? () => false : () => true;
    const parts = (text) => `, ${text.split(', ').map(norm).join(', ')}, `;
    const asked = parts(place);
    const at = ctx.shop.from({ place, system }); // the lists of shops write "Levski" for what the player's place calls "Levski, Delamar"
    const same = at?.placeId ? samePlace(at) : () => false;
    return (o) => (!system || o.system === system) && (parts(o.place).startsWith(asked) || parts(o.place).endsWith(asked) || same(o));
  }
  const fineAt = (name, scu, o) => { const f = ctx.law?.fineFor(name, scu, o); const land = f && ctx.law.landOf(o); return f ? { land: LANDS[land] ?? land, fine: f.fine, over: f.over } : null; };

  // --- What one thing is worth ---
  /** The ship whose parts the player can change. A rented one keeps those it came with. */
  const ownShip = () => { const { shipId } = ctx.coach.player(); return ctx.book.get().rented.includes(shipId) ? null : shipOf(shipId); };
  /** Does it fit the ship, and is it better than what sits there now: the part the player put in, or else the one the ship came with? The first number of a part decides. */
  function fitsOf(e) {
    const ship = e.component ? ownShip() : null;
    const slots = ship && ctx.hangar?.slotsOf(ship.id);
    const same = (slots ?? []).filter((s) => s.type === e.component.type);
    if (!same.length) return null;
    const answer = { ok: false, slot: null, size: Math.max(...same.map((s) => s.max)), mine: null, own: null, better: null, gain: null, metric: null, stock: null, label: same[0].label, ship: { id: ship.id, name: ship.name } };
    const noted = ctx.hangar.fittedIn(ship.id);
    const partIn = (s) => entryOf(noted[s.id]) ?? entryOf(s.stockUuid) ?? (s.stockName ? ctx.m.catalog.find('item', s.stockName) : null);
    const [main] = e.stats;
    const numberOf = (part) => part?.stats.find((x) => x.key === main?.key)?.value ?? null;
    const open = same.filter((s) => ctx.hangar.fits(e, s));
    if (!open.length) return answer;
    const sign = main?.better === 'low' ? -1 : 1;
    const [slot] = open.filter((s) => s.stockUuid === open[0].stockUuid).sort((a, b) => sign * ((numberOf(partIn(a)) ?? 0) - (numberOf(partIn(b)) ?? 0))); // of equal slots the one with the weakest part
    const [stock, mine] = [partIn(slot), main?.value ?? null];
    const own = numberOf(stock);
    const known = mine != null && own != null;
    return {
      ...answer, ok: true, slot: slot.id, mine, own, better: known ? sign * (mine - own) > 0 : null, gain: known && own ? (sign * (mine - own)) / Math.abs(own) : null,
      metric: main ? { key: main.key, label: main.label ?? null, unit: main.unit ?? null } : null, stock: stock && { id: stock.id, name: stock.name },
    };
  }
  /** What it costs to be caught with it, where the player is first, then the dearest. */
  function lawOf(e, amount, at) {
    if (!data().banned.has(norm(e.name))) return null;
    const land = at && ctx.law.landOf(at);
    const rows = GROUNDS.map((ground) => fineAt(e.name, e.kind === 'commodity' ? amount : null, ground)).filter(Boolean).map((f) => ({ ...f, here: f.land === (LANDS[land] ?? land) }));
    return rows.length ? rows.sort((a, b) => b.here - a.here || b.fine - a.fine) : null;
  }
  /** Of a painted version that no shop buys: the plain one, when shops buy that. */
  function plainOf(e) {
    const name = e.kind === 'item' && !e.sell.length ? e.name.replace(/\s*"[^"]+"/, '').trim() : e.name;
    const plain = name === e.name ? null : ctx.m.catalog.find('item', name);
    return plain?.sell.length && whatIs(plain) === whatIs(e) ? plain.id : null;
  }
  /** How much of it is on the list "What I have", which is saved the way a link carries it: "id:3,id:12.5". */
  const onList = (id) => String(ctx.settings.get().selling ?? '').split(',').map((x) => x.split(':')).reduce((n, [own, many = 1]) => (own.trim() === id ? n + (above(many) ?? 0) : n), 0);
  const leftOf = (id) => (ctx.book.get().stash.some((s) => s.entryId === id) ? ctx.api.stash().filter((s) => s.entryId === id).map((s) => ({ ...s, short: ctx.shop.short(s.place) })) : []);

  /** What refining an amount brings, how much more that is than the raw ore at this price, and the nearest refinery: all of them pay the same for it raw. */
  function refined(ore, amount, price, how) {
    const got = ctx.api.refine(ore.key, amount, null, how);
    if (!got) return null;
    const [near = null] = [got.station, ...got.stations].filter(Boolean).map((r) => ({ ...r, flight: ctx.shop.flight({ place: r.station, system: r.system }, how) })).sort((a, b) => ctx.shop.wayCost(a.flight) - ctx.shop.wayCost(b.flight));
    return { ...got, near, more: got.sum == null || !price ? null : Math.round(got.sum - amount * price) };
  }

  const piecesOf = (e, amount) => { const n = above(amount); return (e.kind === 'commodity' ? n : Math.floor(n)) || null; };
  /**
   * What a thing is worth, where to take it, and what else to do with it. `amount` is SCU for cargo (`cargo` true), else pieces; the bars and the shops count with it. A bar where the place takes none of it has no sum but a `why`, as in worthOf().
   * For an amount `best` is the place that pays the most for exactly that much: `sum` for the `sold` it has room for. `more` is what this brings above the place where the player stands, null when it is no gain, and `dearer` a place that pays more for 1 SCU, but has not got the room.
   * `verdict` is what to do, by the order in data/worth.js: refining only where there is a raw price to hold it against. `band` is what one piece of gear is worth carrying for, and `fly` false when all of it brings too little for a flight.
   * Without a price that counts, `why` says so (no, old, full) and `last` is the last report.
   * While "Guide me" is on (o.guided goes before the switch) the shops of the own star system answer, as long as a price there counts. `guided`, and `buy.guided` for buying, is its name where that gave another answer: then everything that names a
   * shop is about it alone, but `elsewhere`. Else it is null, and nothing is different.
   * `buy.as` is the look that `buy.pick` sells, where only its color is another one: offers() has the shops of this very thing.
   * It asks nobody: `unasked` is the ship of the player while the wiki was never asked for its slots, and `fits` is null until shipPlan() of that ship did.
   */
  function worth(id, o) {
    const e = entryOf(id);
    if (!e) return null;
    const x = ctx.entry(e.id);
    const { R } = ctx.shop;
    const cargo = e.kind === 'commodity';
    const amount = piecesOf(e, options(o).amount);
    const much = amount ?? 1;
    const at = ctx.shop.from(options(o).from);
    const how = { from: at, shipId: ctx.settings.get().shipId, illegal: !!e.illegal, guided: options(o).guided, [cargo ? 'scu' : 'count']: amount };
    const look = (offer) => (offer ? seen(offer, { at, shipId: how.shipId }) : null);
    const isOre = ctx.shop.kindOf(e) === 'raw';
    /** Raw ore sells for the same price everywhere, so of one price the newest report counts, wherever it comes from: the page of the ore says the same age. */
    const confirmed = (p) => (isOre ? { ...p, updatedAt: Math.max(...e.sell.filter((x) => x.price === p.price).map((x) => x.updatedAt ?? 0), p.updatedAt ?? 0) } : p);
    const pays = (offer) => (offer ? { sum: null, sold: null, ...confirmed(look(offer)) } : null);
    const top = (list) => ctx.shop.best(list, how)?.offer ?? null;
    const gain = (p) => (amount ? p.sum ?? 0 : p.price);
    const by = ctx.shop.tie({ illegal: how.illegal });
    /** The best of each group, without places that are too small for the ship. */
    const tops = (list, group) => [...Map.groupBy(list, group).values()].map(top).filter((p) => p && !p.tight).sort((a, b) => gain(b) - gain(a) || b.price - a.price || by(a, b)).map(pays);

    const [[got], guided] = ctx.shop.answers(e, ['best'], how);
    const every = ctx.shop.counted(e);
    const open = guided ? every.filter((p) => p.system === guided) : every;
    const best = pays(got?.offer);
    const here = pays(top(open.filter((p) => ctx.shop.flight(p, how)?.here)));
    const dear = amount ? ctx.shop.best(e, { ...how, scu: null, count: null, keep: guided })?.offer : null; // the answer for 1 SCU
    const looks = e.kind === 'item' && e.buy.length ? ctx.kit?.looks(e).all ?? [] : []; // a look that differs only in its color does the same, as gearCompare() has it
    const inShops = looks.length > 1 ? { ...e, buy: looks.flatMap((l) => l.buy.map((p) => ({ ...p, look: l.name }))) } : e;
    const [[pick, cheapest, nearest], own] = e.buy.length ? ctx.shop.answers(inShops, ['pick', 'cheapest', 'nearest'], { ...how, amount: much }) : [[], null];
    const shops = pick ? { pick: look(pick), cheapest: look(cheapest), nearest: look(nearest), as: pick.look && norm(pick.look) !== norm(e.name) ? pick.look : null, guided: own } : null;
    const bar = (is, { sum, sold, why, least, place, short, oldest }) => ({ is, sum, sold, why, least, place, short, updatedAt: oldest });
    const bars = amount ? [best && bar('best', best), here && !best.here && bar('here', here), e.usualSell && { is: 'usual', sum: Math.round(amount * e.usualSell), sold: amount, why: null, least: null, place: null, short: null, updatedAt: null }].filter(Boolean) : [];
    const [most, near] = ['best', 'here'].map((is) => bars.find((b) => b.is === is)?.sum ?? null);
    const more = most != null && near != null ? most - near : 0;

    const fits = fitsOf(e);
    const price = best?.price ?? null;
    const ore = data().ores.get(e.id);
    const raw = price ?? ore?.rawPrice ?? null;
    const refine = ore?.refinedId && ore.refinedPrice ? refined(ore, much, raw, how) : null;
    const melts = refine && (raw != null || refine.station) ? { refined: ore.refinedPrice * (1 + (refine.station?.bonus ?? 0) / 100), raw: raw ?? 0 } : null; // where nobody buys it raw, what is made of it is all it brings, if a refinery takes it
    const aside = best ? e.sell.filter((p) => !p.old && canSell(p) && !every.includes(p) && (!guided || p.system === guided)) : [];
    const older = (amount ? stops.valued(aside, amount) : aside).filter((p) => gain(p) > gain(best)).sort((a, b) => gain(b) - gain(a) || b.updatedAt - a.updatedAt)[0] ?? null;
    const places = (list) => new Set(list.filter((p) => !p.old).map(spotOf)).size;
    const costs = !cargo && price && shops ? shops.pick.price / price : 0;
    return {
      id: e.id, name: e.name, kind: ctx.shop.kindOf(e), what: whatIs(e), cargo, illegal: how.illegal,
      verdict: ctx.shop.verdict({ goal: x.goal, fits, refine: melts, best, reports: e.sell.length, wanted: x.wanted.length, uses: x.usedIn.count, shops: e.buy.length }),
      band: ctx.shop.band(e, price), fly: best && (cargo || best.here || much * price >= R.SLOT),
      best, guided, here, without: pays(got?.without), beyond: pays(got?.beyond), small: pays(got?.small), older: pays(older), last: best ? null : look(stops.newest(e.sell)), why: best ? null : stops.whyNot(e.sell, [], much),
      dearer: dear?.price > price && !samePlace(best)(dear) ? pays(top(open.filter(samePlace(dear)))) : null, safer: how.illegal && best && ctx.shop.watched(best) ? tops(open.filter((p) => !ctx.shop.watched(p)), () => 0)[0] ?? null : null,
      usual: best && ctx.shop.usual(best), lone: ctx.shop.lone(e, { ...how, keep: guided }), usualSell: e.usualSell, placesSell: places(e.sell), placesBuy: places(e.buy), oldSell: e.sell.filter((p) => p.old).length,
      bars, more: more > 0 ? more : null,
      marks: tops(open, (p) => `${p.system}|${(ctx.shop.place(p)?.around || p.place).split(', ').at(-1)}`).slice(0, MARKS), elsewhere: tops(every.filter((p) => p.system !== (at?.system ?? ctx.shop.home())), (p) => p.system),
      buy: shops, times: costs >= R.LONE ? Math.round(costs) : null, fits, unasked: (e.component && ctx.hangar?.unasked(ownShip()?.id)) ?? null, refine, law: lawOf(e, much, at), twin: data().twins.get(e.id) ?? null, plain: plainOf(e),
      uses: { count: x.usedIn.count, keys: [x.usedIn.key].filter(Boolean) }, wanted: x.wanted.length, goal: x.goal, piece: e.piece ?? null, gem: e.piece && price ? Math.round(e.piece * price) : null, left: leftOf(e.id), owned: onList(e.id),
    };
  }
  /** The same in short for a list of { id, amount }: what each thing brings at its best place, which is where `sold` of it has room. Without a sum `why` is no, old or full (no price counts), room, or boxes: then `least` is the smallest box they take. `guided` as in worth(), and `band` too: by one piece, however many there are. */
  function worthOf(list, o) {
    const how = { from: ctx.shop.from(options(o).from), shipId: ctx.settings.get().shipId, guided: options(o).guided };
    return (Array.isArray(list) ? list : []).map((x) => {
      const e = entryOf(x?.id);
      const many = said(x?.amount ?? x?.scu) ?? 1;
      const amount = e && !isCargo(e) ? Math.floor(many) : many;
      const [[got], guided] = e ? ctx.shop.answers(e, ['best'], { ...how, amount }) : [[], null];
      const best = got?.offer ?? null;
      const { sum, sold, why, least } = amount && best ? best : { sum: best && 0, sold: best && 0, why: e && !best ? stops.whyNot(e.sell, [], amount) : null, least: null };
      const { place = null, short = null, system = null, price = null, updatedAt = null, oldest = updatedAt } = best ?? {};
      return { id: typeof x?.id === 'string' ? x.id : null, amount, sum, sold, why, least, place, short, system, band: ctx.shop.band(e, price), guided, updatedAt: oldest };
    });
  }
  /**
   * All shops of one thing with the way to each: who buys it, or with `side` buy or rent who has it. `first` is the shop that worth() names (of this very color, see `buy.as` there), for `amount` SCU or pieces, with `guided` as there. The rows are all there are, whatever "Guide me" says.
   * In `rows` each report stands once, in its group: open, shut (full, or sold out), old (over 60 days). In each the best one comes first: by its price, with an amount by the `sum` it pays for the `sold` it takes, for a buyer by the sum with the way.
   * `upTo` is the largest box a place deals in when a larger one could be in the load. `systems` are the star systems of the open rows with the best price there, the player's own one first.
   */
  function offers(id, o) {
    const e = entryOf(id);
    if (!e) return null;
    const { side: asked, amount: given, from = null, guided: wish } = options(o);
    const side = ['buy', 'rent'].includes(asked) ? asked : 'sell';
    const selling = side === 'sell';
    const [at, shipId, amount] = [ctx.shop.from(from), ctx.settings.get().shipId, piecesOf(e, given)];
    const how = { from: at, shipId, illegal: !!e.illegal, rent: side === 'rent', [e.kind === 'commodity' ? 'scu' : 'count']: amount ?? (selling ? null : 1) };
    const look = (offer) => (offer ? { ...(selling && { sum: null, sold: null }), ...seen(offer, { at, shipId }) } : null);
    const alone = (offer) => (selling && amount ? stops.valued([offer], amount)[0] : offer);
    const costOf = (offer) => { const { cost = null, load = null, total: all = null } = selling ? {} : ctx.shop.ranked([offer], how)[0]; return { cost, load, total: all }; };
    const by = selling ? ((tie) => (a, b) => (b.sum ?? 0) - (a.sum ?? 0) || b.price - a.price || tie(a, b))(ctx.shop.tie(how)) : (a, b) => a.total - b.total || (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
    const GROUPS = ['open', 'shut', 'old'];
    const rows = (e[side] ?? []).map((offer) => ({
      ...look(alone(offer)), group: offer.old ? 'old' : (selling ? canSell : ctx.shop.sells)(offer) ? 'open' : 'shut', ...costOf(offer), ...counterOf(offer), usually: ctx.shop.usual(offer),
      upTo: stops.boxesAt([{ kind: e.kind, at: [{ amount: amount ?? Infinity, offer }] }], shipOf(shipId)?.box),
    })).sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || by(a, b));
    const open = rows.filter((r) => r.group === 'open');
    const own = at?.system ?? ctx.shop.home();
    const [[top, cheapest = null, nearest = null], guided] = ctx.shop.answers(e, selling ? ['best'] : ['pick', 'cheapest', 'nearest'], { ...how, guided: wish });
    return {
      side, first: look(selling ? top?.offer : top), cheapest: look(cheapest), nearest: look(nearest), guided, rows,
      systems: [...Map.groupBy(open, (r) => r.system)].map(([system, list]) => { const [top] = [...list].sort((a, b) => (selling ? b.price - a.price : a.price - b.price)); return { system, n: list.length, top: top.price, updatedAt: top.updatedAt }; })
        .sort((a, b) => (b.system === own) - (a.system === own) || b.n - a.n),
      low: open.length ? Math.min(...open.map((r) => r.price)) : null, usual: selling ? e.usualSell ?? null : null,
    };
  }
  Object.assign(ctx, { worth, worthOf });

  // --- Trade runs ---
  /**
   * What the player can put into a run: their ship, its hold and their money, or what was typed for this page, 0 as well. `ask` names what nobody said: the numbers that the settings
   * begin with are no answer. While "Guide me" is on, a run stays in the own star system and leaves a fifth of the money.
   */
  function means(o) {
    const { shipId, scu, money, system, from = null, guided = ctx.coach.guides(), legalOnly, by } = options(o);
    const [me, set, at] = [ctx.coach.player(), ctx.settings.get(), ctx.shop.from(from)];
    const ship = shipOf(shipId ?? me.shipId);
    const hold = ship && ctx.coach.holdOf(ship);
    const space = said(scu) ?? (ship ? (ship.id === me.shipId && hold && set.scu ? set.scu : hold) : set.scu === DEFAULTS.scu ? null : set.scu);
    const own = said(money) ?? me.money;
    const only = guided ? ctx.shop.nearby({ guided: true, from: at }) : system === undefined ? set.system : system;
    const flies = ship?.id ?? set.shipId;
    return {
      ask: space == null ? 'ship' : own == null ? 'money' : null,
      with: { ship: ship && { id: ship.id, name: ship.name }, scu: space, box: ship?.box ?? null, money: own, spend: own == null ? null : guided ? own * NEARLY : own, system: (typeof only === 'string' && only) || null, legalOnly: ctx.shop.legalOnly(legalOnly), guided: !!guided, from: at, by: by === 'hour' ? 'hour' : 'profit' },
      shipId: flies, noJump: !!ship && NO_JUMP_MODULE.test(ship.name), home: at?.system ?? ctx.shop.home(), lands: landsWith(flies), flightTo: once((o) => ctx.shop.flight(o, { from: at, shipId: flies })),
    };
  }
  // --- Shelves the player found empty ---
  const SHELF = 2 * 3600000; // nobody reports how fast a shop fills up again, so it is not held against it for long
  const bare = (id, o) => {
    const at = ctx.book.get().shelves[`${id}:${o?.terminalId}`];
    return at != null && at > (o.updatedAt ?? 0) && ctx.now() - at < SHELF;
  };
  /** Did the player find the shop of this run without what they wanted? `on` writes it down or takes it back. */
  function shelf(key, on) {
    const [, id, terminal] = /^(.+):(\d+):\d+$/.exec(typeof key === 'string' ? key : '') ?? [];
    if (id == null) return false;
    if (on !== undefined) {
      const { [`${id}:${terminal}`]: was, ...rest } = ctx.book.get().shelves;
      const now = Object.fromEntries(Object.entries(rest).filter(([, at]) => ctx.now() - at < SHELF));
      if (on || was != null) { ctx.book.setShelves(on ? { ...now, [`${id}:${terminal}`]: ctx.now() } : now); ctx.emit('book', null); }
    }
    return bare(id, entryOf(id)?.buy.find((o) => o.terminalId === Number(terminal)));
  }
  const between = (from, to, me) => ctx.shop.flight(to, { from, shipId: me.shipId });
  /** What a run could bring in an hour. Known only where both ends load by themselves and no tunnel lies between. */
  function hourOf(w, me) {
    if (ENDS.some((end) => !data().loads.has(w[end].terminalId))) return null;
    const flight = between(w.from, w.to, me);
    return !flight || flight.jumps || flight.seconds == null ? null : (w.profit * 3600) / (flight.seconds + 2 * autoLoad(w.scu, w.boxes, me.with.box).seconds);
  }
  /** What says which run comes first. Of two with the same profit both flights together count. */
  const order = (me) => ({ now: ctx.now(), trip: ({ from, to }) => asOne([me.flightTo(from), between(from, to, me)]), hour: me.with.by === 'hour' ? once((w) => hourOf(w, me)) : () => null });
  /** All ways to earn something, a list for each cargo. */
  function gather(me, { id = null, from = () => true, to = () => true, spend = me.with.spend, open = false } = {}) {
    const { scu, box, system, legalOnly } = me.with;
    const leaves = open && ctx.danger?.avoid(); // for a list, not for a run somebody has picked or is on
    const inside = (o) => (!system || o.system === system) && (!leaves || ctx.danger.fine(o));
    const known = { now: ctx.now(), scu, money: spend, box, lands: me.lands, from: (o) => inside(o) && from(o), to: (o) => inside(o) && to(o) };
    const only = id == null ? null : entryOf(id)?.id;
    return data().cargo.filter((e) => (id == null || e.id === only) && ctx.shop.allowed(e, legalOnly)).map((e) => waysOf(e, { ...known, from: (o) => known.from(o) && !bare(e.id, o) })).filter((ways) => ways.length);
  }
  const tunnel = (w, me) => ENDS.some((end) => w[end].system !== me.home);
  const lands = (w) => !w.tight.length;
  /** The best way of each cargo, the best run without a jump tunnel, and the one that answers: through a tunnel only when that is clearly better. A place with too small pads never answers. */
  function answersOf(groups, me, fits = () => true) {
    const by = order(me);
    const best = (test) => groups.flatMap((all) => { const ways = all.filter(test); const top = topWay(ways, by); return top ? [{ ...top, ways: ways.length }] : []; }).sort(better(by));
    const rows = best(fits);
    const [first = null, near = null] = [rows.find(lands), (rows.some((w) => tunnel(w, me)) ? best((w) => fits(w) && !tunnel(w, me)) : rows).find(lands)];
    const gain = first && near && by.hour(first) && by.hour(near) ? by.hour : (w) => w.profit; // where only one of the two times is known, their profits compare
    return { rows, near, best: first && tunnel(first, me) && near && gain(first) <= ctx.shop.R.CLEARLY * gain(near) ? near : first };
  }
  const keyOf = (w) => [w.id, w.from.terminalId, w.to.terminalId].join(':');
  /** A way with all that a page shows of it. */
  function dress(w, me) {
    if (!w) return null;
    const byHand = ENDS.filter((end) => !data().loads.has(w[end].terminalId));
    const [from, to] = ENDS.map((end) => endAt(w[end], me));
    const flight = between(w.from, w.to, me);
    const loading = byHand.length < 2 ? autoLoad(w.scu, w.boxes, me.with.box) : null; // at an end that has it
    const run = {
      key: keyOf(w), ...w, from, to, boxCount: howMany(w.scu, w.boxes), flight, way: from.flight, tunnel: tunnel(w, me), byHand, loading,
      perHour: hourOf(w, me),
    };
    return { ...run, warnings: [...(ctx.danger?.of([from, to]) ?? []), ...thinkTwice(run, { now: ctx.now(), money: me.with.money, safe: (o) => !!o.there?.armistice, fine: (o) => fineAt(w.name, w.scu, o), noJump: me.noJump })] };
  }
  /** What can be had from there with the money they have by then: back to where the run began, or anywhere. */
  function after(w, me, { back = true, money = me.with.money + w.profit } = {}) {
    const groups = gather(me, { spend: money * (me.with.guided ? NEARLY : 1), from: samePlace(w.to), ...(back && { to: samePlace(w.from) }) });
    return dress(answersOf(groups, me).best, { ...me, with: { ...me.with, money } });
  }
  const withBack = (w, me) => (w ? { ...dress(w, me), back: after(w, me) } : null);

  /**
   * One row for each cargo, its best way, and the runs that answer: the best anywhere, the best without the tunnel, and the best that is bought where the player stands.
   * `with` says what was counted with. `all` with an `id` gives every way of that cargo. `unguided`: what would answer without "Guide me", when that is something else.
   * `by: 'hour'` puts what a run brings in an hour before its profit, in all of that. Where the time is not known (by hand at one end, or through a tunnel) it comes after those, by its profit.
   */
  function runs(o) {
    const { id = null, start = null, all = false } = options(o);
    const me = means(o);
    const none = { best: null, near: null, here: null, rows: [], ways: 0, back: null, unguided: null, ask: me.ask, with: me.with, marks: ctx.danger?.count() ?? 0 };
    if (me.ask) return none;
    const from = startsAt(start);
    const groups = gather(me, { id, from, open: true });
    const got = answersOf(groups, me);
    const here = me.with.from ? answersOf(groups, me, (w) => !!me.flightTo(w.from)?.here).best : null;
    const every = all && id != null ? groups.flat().sort(better(order(me))) : null;
    const same = (a, b) => !!a && !!b && keyOf(a) === keyOf(b) && a.scu === b.scu;
    const best = withBack(got.best, me);
    const free = me.with.guided ? means({ ...options(o), guided: false }) : null;
    const other = free && answersOf(gather(free, { id, from, open: true }), free).best;
    return {
      ...none, best, near: same(got.near, got.best) ? best : dress(got.near, me), here: same(here, got.best) ? best : withBack(here, me), rows: (every ?? got.rows).map((w) => dress(w, me)),
      ways: groups.reduce((n, ways) => n + ways.length, 0), back: best?.back ?? null, unguided: other && !same(other, got.best) ? dress(other, free) : null,
    };
  }
  ctx.runs = runs;

  const EACH = 2; // shops to buy a cargo at, for each pair of star systems: more of them are the same run once again
  const pair = (w) => `${w.from.system}>${w.to.system}`;
  const WORTH = 0.1; // of the best run between the same two star systems: what brings less is not worth the flight
  /**
   * The good runs side by side: for each cargo the best ways inside every star system and between every two of them, the most profit first. Whoever plays with "Guide me" keeps a fifth of the money,
   * but nothing is held back for its star system here: `from.system` and `to.system` say where a run goes. `with` says what was counted with.
   */
  function allRuns(o) {
    const me = means({ ...options(o), system: null, guided: false });
    delete me.with.by; // each number has its column here, and the player sorts by any of them
    if (ctx.coach.guides() && me.with.money != null) me.with.spend = me.with.money * NEARLY;
    if (me.ask) return { rows: [], ask: me.ask, with: me.with, pace: null, marks: 0 };
    const { id = null, start = null } = options(o);
    const by = order(me); const first = better(by);
    const good = gather(me, { id, from: startsAt(start), open: true }).flatMap((all) => [...Map.groupBy(all, pair).values()].flatMap((ways) => {
      const shops = [...Map.groupBy(ways, (w) => w.from.place).values()].map((same) => topWay(same, by)).sort(first);
      return [...shops.filter(lands), ...shops.filter((w) => !lands(w))].slice(0, EACH);
    })).sort(first);
    const best = new Map(); // the pair of star systems → its best profit. The first one may be to a pad that is too small, so all are looked at
    for (const w of good) best.set(pair(w), Math.max(best.get(pair(w)) ?? 0, w.profit));
    const [inside, between] = [true, false].map((one) => good.filter((w) => w.profit >= WORTH * best.get(pair(w)) &&  (w.from.system === w.to.system) === one));
    return { rows: [...inside, ...between].sort(first).map((w) => dress(w, me)), ask: null, with: me.with, pace: ctx.travel.pace(me.shipId), marks: ctx.danger?.count() ?? 0 };
  }

  /** Why a run can't be had any more, and the report that says so. Of what is `held` already only the report of the buyer counts. */
  function goneOf(e, from, to, me, held) {
    const say = (why, o, less = null) => ({ why, offer: o ? seen(o, { at: me.with.from, shipId: me.shipId }) : null, less });
    if (!from || !to) return say('none');
    const ends = [[from, 'buy'], [to, 'sell']].slice(held ? 1 : 0);
    const old = ends.find(([o]) => o.old);
    if (old) return say('old', old[0]);
    if (!held && !ctx.shop.sells(from)) return say('empty', from);
    if (!held && bare(e.id, from)) return say('found', from);
    if (!canSell(to)) return say('full', to);
    if (to.price <= from.price) return say('price', to, from.price - to.price);
    const late = ends.find(([o, side]) => !ctx.shop.counted(e[side].filter((x) => me.lands(x) || x === o), { side }).includes(o));
    return late ? say('old', late[0]) : null;
  }
  /**
   * One run by its key, with another amount of cargo if one is given: never more than the space, the money, the shelf and the room allow, and `most` says how much that is.
   * `safe` is the load that leaves a fifth of the money, `back` the way back, and `onward` the best run from where this one ends when there is no way back.
   * `bought: true` says that the amount lies in the hold already. Then only the place that buys it can take less or end the run, and `money` is what they had before they paid, null when that is not known.
   */
  const run = (key, o) => loadOf(key, options(o).amount, means(o), options(o).bought === true);
  function loadOf(key, amount, me, bought = false) {
    const [, id, ...terminals] = /^(.+):(\d+):(\d+)$/.exec(typeof key === 'string' ? key : '') ?? [];
    const e = id == null ? null : entryOf(id);
    const [from, to] = ['buy', 'sell'].map((side, i) => e?.[side].find((x) => x.terminalId === Number(terminals[i])) ?? null);
    const held = (bought && Math.floor(above(amount))) || null;
    const gone = goneOf(e, from, to, me, held);
    const ask = held ? null : me.ask;
    const got = { ask, with: me.with, name: e?.name ?? null, run: null, gone, most: null, step: null, safe: null, money: null, back: null, onward: null };
    const ends = from && to && { from: endAt(from, me), to: endAt(to, me), flight: between(from, to, me) };
    const known = { ...got, from: null, to: null, flight: null, ...ends };
    if (gone || ask) return known;
    const { scu, spend, box, money } = me.with;
    const full = loadFor(from, to, { scu, money: spend, box });
    if (held) { const takes = stops.taken(held, to); Object.assign(full, { scu: takes, limit: takes < held ? stops.whyNot([], [to], held) : null }); }
    if (full.scu < 1) return { ...known, gone: { why: full.limit, offer: ['room', 'boxes'].includes(full.limit) ? known.to : known.from, less: null }, most: { scu: 0, limit: full.limit } };
    const step = full.boxes?.[0] ?? 1;
    const sums = (l) => ({ scu: l, cost: l * from.price, profit: l * (to.price - from.price) });
    const load = (space, budget) => sums(loadFor(from, to, { scu: space, money: budget, box }).scu);
    const wanted = held ? sums(full.scu) : load(Math.min(scu, Math.max(step, said(amount) ?? scu)), spend);
    const w = { id: e.id, name: e.name, illegal: !!e.illegal, from, to, ...full, ...wanted, bought: !!held, oldest: held ? to.updatedAt : Math.min(from.updatedAt, to.updatedAt), tight: (held ? ['to'] : ENDS).filter((end) => !me.lands({ from, to }[end])) };
    const paid = (held ?? w.scu) * from.price;
    const had = Math.max(money, paid); // who bought it had that much at least
    const end = had - paid + w.scu * to.price;
    const less = !held && w.cost >= NEARLY * money ? load(scu, NEARLY * money * (1 - 1e-9)) : null; // under the border of the warning, not on it
    const back = after(w, me, { money: end });
    return {
      ...known, run: dress(w, { ...me, with: { ...me.with, money: had } }), most: { scu: full.scu, limit: full.limit }, step, safe: less?.scu >= 1 ? { ...less, boxCount: howMany(less.scu, full.boxes), keeps: money - less.cost } : null,
      money: money >= paid ? { now: money, after: money - paid, end } : null, back, onward: back ? null : after(w, me, { money: end, back: false }),
    };
  }

  ctx.trading = { means, gather, between, startsAt, lands, dress, loads: (o) => data().loads.has(o.terminalId) }; // for the loops

  // --- Everything at once ---
  /**
   * Where a list of { id, scu } sells best; for gear scu is the number of pieces. `from` is where the player is, else where the game or they themselves say. See data/stops.js for what the
   * answer holds. `rows` has the first `limit` of `total` places, `things` the list itself as the data knows it, each under the id it was asked by. `legalOnly: true` leaves illegal things on board.
   * `system` keeps to one star system, null to none of them. Without it the stops lie in the own one while "Guide me" is on (o.guided goes before the switch), as long as somebody there buys any of it: `guided` is its name where that gave another answer.
   * The rows are all places even then. What nobody buys in the star system that answered has the best offer from outside of it as `elsewhere`.
   */
  function sellAll(list, o) {
    const { system, guided: wish = system === undefined ? undefined : false, from = null, shipId = ctx.settings.get().shipId, limit = 20, legalOnly } = options(o);
    const at = ctx.shop.from(from);
    const held = (Array.isArray(list) ? list : []).flatMap((x) => { const e = entryOf(x?.id); return e ? [{ e, x }] : []; });
    const point = ({ place, system: s }) => ({ place, system: s });
    let rows = null; // of all places, or of the star system that was asked for
    const ask = (keep) => {
      const all = stops.sellAll(ctx.m.catalog, held.filter(({ e }) => legalOnly !== true || !e.illegal).map(({ x }) => x), {
        system, keep, from: at, now: ctx.now(), home: ctx.shop.home(), box: shipOf(shipId)?.box ?? null, trip: (a, b) => ctx.travel.flight(point(a), point(b), shipId),
        lands: landsWith(shipId), watched: ctx.shop.watched, fine: (x, stop) => fineAt(x.name, x.kind === 'commodity' ? x.amount : null, stop),
      });
      rows ??= all.rows;
      return all;
    };
    const [got, guided] = ctx.shop.guide({ from: at, guided: system ? false : wish }, ask, (x) => [...(x.pair?.stops ?? [x.single]), ...(x.second?.stops ?? [])]);
    const outside = (l) => { const inside = system || guided; return inside ? ctx.shop.best(entryOf(l.id).sell.filter((p) => p.system !== inside), { from: at, shipId, illegal: l.illegal })?.offer : null; };
    const look = (offer) => (offer ? seen(offer, { at, shipId }) : null);
    const told = (r) => ({ ...r, short: ctx.shop.short(r.place), days: daysOf(r.oldest), minutes: r.flight?.seconds == null ? null : r.flight.seconds / 60, jumps: r.flight?.jumps ?? null, here: !!ctx.shop.flight(r, { from: at, shipId })?.here });
    const both = (p) => p && { ...p, days: Math.max(...p.stops.map((s) => told(s).days)), stops: p.stops.map(told) };
    return {
      ...got, guided, rows: rows.slice(0, limit).map(told), total: rows.length, single: got.single && told(got.single), pair: both(got.pair), second: both(got.second), safer: both(got.safer),
      watched: got.watched.map((w) => ({ ...w, short: ctx.shop.short(w.stop) })), nowhere: got.nowhere.map((l) => ({ ...l, offer: look(l.offer), elsewhere: look(outside(l)) })),
      things: held.map(({ e, x }) => ({ ...row(e), id: x.id })), pace: ctx.travel.pace(shipId), from: at && { ...at, short: ctx.shop.short(at.place) },
    };
  }
  ctx.sellAll = sellAll;

  // --- The way there ---
  const point = ({ place, system }) => ({ place, system });
  const total = (list, of) => list.reduce((n, x) => n + of(x), 0);
  const oldestOf = (dates) => { const known = dates.filter((t) => t != null); return known.length ? Math.min(...known) : null; };
  const isCargo = (e) => e.kind === 'commodity';
  /** Right after the start nothing is known of a thing but its id. */
  const waiting = () => !ctx.m.catalog.list.length;
  /** Goods the way the pages name them: { id: amount }, one { id, count }, a list of those, an id alone, or true for all in `amounts`. */
  function goodsOf(x, amounts, usual) {
    const many = options(amounts);
    const each = (o) => Object.entries(o).map(([id, count]) => ({ id, count }));
    const list = Array.isArray(x) ? x : x === true ? each(many) : typeof x === 'string' || typeof options(x).id === 'string' ? [x] : each(options(x));
    return list.flatMap((g) => {
      const one = typeof g === 'string' ? { id: g } : options(g);
      const e = entryOf(one.id) ?? (waiting() && typeof one.id === 'string' ? { id: one.id, name: null, kind: one.id.startsWith('commodity|') ? 'commodity' : null } : null);
      const amount = e && piecesOf(e, one.count ?? one.amount ?? one.scu ?? many[e.id] ?? usual(e));
      return amount ? [{ ...one, e, amount }] : [];
    });
  }
  const toSell = (x, amounts) => goodsOf(x, amounts, (e) => onList(e.id) || 1);
  const toGet = (x, amounts) => goodsOf(x, amounts, () => 1);

  /**
   * The two ends of a run as stops. Its key names the very shops, so another one in the same place does not count.
   * An amount that is named is the load they set out with: what money they have by now does not change it. The shelf, the room and the ship do, until it is `bought`.
   */
  function endsOf(key, asked, amounts, bought) {
    const [, id] = /^(.+):\d+:\d+$/.exec(key) ?? [];
    const much = above(options(amounts)[id]);
    const me = means();
    const got = id == null ? null : loadOf(key, much, much ? { ...me, ask: me.with.scu == null ? 'ship' : null, with: { ...me.with, money: Infinity, spend: Infinity } } : me, bought === true);
    if (!got?.from) return null;
    const count = (bought === true && much) || (got.run?.scu ?? much);
    const load = { id, count, ...(got.run?.scu === count && { boxes: got.run.boxCount, loading: got.run.loading }) };
    const same = (s, o) => ctx.shop.place(s)?.id === ctx.shop.place(o)?.id;
    return [['buy', got.from], ['sell', got.to]].map(([does, o]) => ({ ...point(o), ...asked.find((s) => s[does] && same(s, o)), [does]: load, terminalId: o.terminalId }));
  }
  /** Where somebody mines: the area with this name, or the one this point belongs to if no ship lands there. */
  function areaOf({ place, system }, p) {
    const areas = ctx.m.areas.filter((a) => !system || a.system === system);
    return areas.find((a) => a.name === place) ?? (p && LANDINGS.has(p.kind) ? null : areas.find((a) => a.places.includes(place))) ?? null;
  }
  const onMap = (to, shipId) => !!ctx.travel.flight(point(to), point(to), shipId);
  /** The point of an area to fly to: the one that was named, of a whole area the quickest to reach. The map of the game wants "Derelict Outpost, Adir" for what the list of areas calls "Derelict Outpost (Adir)". */
  function pointOf({ area, place, spot }, at, shipId) {
    const far = (to) => ctx.shop.wayCost(at && ctx.shop.flight(to, { from: at, shipId }));
    const points = (area.name === place ? area.places : [place]).map((label) => ({ ...ctx.shop.from({ place: label.replace(/ \((.+)\)$/, ', $1'), system: area.system }), label }));
    return points.filter((to) => onMap(to, shipId)).sort((a, b) => far(a) - far(b))[0] ?? { ...spot, label: place };
  }
  /** What a stop asks for, in one form: where it is, what is done there, and which offers are those of this place. `gone`: neither the lists nor the map of the game know it. */
  function stopOf(s, amounts, shipId) {
    const system = typeof s.system === 'string' ? s.system : null;
    if (!s.place.trim()) return { ...s, gone: true, sell: [], buy: [], rent: [], load: [] };
    const p = ctx.shop.place({ place: s.place, system, placeId: s.placeId });
    const area = areaOf({ place: s.place, system }, p);
    const spot = ctx.shop.from({ place: s.place, system: system ?? area?.system ?? null, placeId: s.placeId ?? null });
    const get = [...toGet(s.buy ?? [], amounts), ...toGet(s.rent ?? [], amounts).map((g) => ({ ...g, rent: true }))];
    return {
      ...s, spot, area, sell: toSell(s.sold ?? s.sell ?? [], amounts), buy: get.filter((g) => !g.rent), rent: get.filter((g) => g.rent), load: toGet(s.load ?? [], amounts),
      there: s.terminalId ? (o) => o.terminalId === s.terminalId : samePlace(spot), gone: ctx.m.places.length > 0 && !p && !area && !onMap(spot, shipId),
    };
  }
  /** What each stop sells: { sold, left } as sellAt() has them. The goods of `amounts` that no stop names are shared out among those that name nothing at all. */
  function salesOf(known, amounts) {
    const of = new Map();
    const at = (goods, all) => stops.sellAt(ctx.m.catalog, goods.map((g) => ({ id: g.e.id, scu: g.amount })), all.map((s) => s.there), { now: ctx.now() });
    for (const s of known) if (s.sell.length) { const { parts: [sold], left } = at(s.sell, [s]); of.set(s, { sold, left }); }
    const named = new Set(known.flatMap((s) => [...s.sell, ...s.buy, ...s.rent, ...s.load]).map((g) => g.e.id));
    const free = toSell(true, amounts).filter((g) => !named.has(g.e.id));
    const open = known.filter((s) => !['sell', 'buy', 'rent', 'load'].some((does) => s[does].length) && !s.refine && !s.job);
    if (!free.length || !open.length) return of;
    const { parts, left } = at(free, open);
    for (const [i, s] of open.entries()) {
      const over = i === open.length - 1 ? left : []; // what nobody takes stands with the last one
      if (!parts[i].length && !over.length) continue;
      s.sell = [...parts[i], ...over].map((x) => ({ e: entryOf(x.id), amount: x.amount }));
      of.set(s, { sold: parts[i], left: over });
    }
    return of;
  }
  /** What the player wrote down somewhere else and sells on this way, the nearest place first and no more than is sold. What lies in their ship is with them, and so is what lies where it is sold. */
  function toFetch(known, sales, at, shipId) {
    const all = ctx.api.stash();
    if (!all.length) return [];
    const far = (s) => ctx.shop.wayCost(at && ctx.shop.flight(s, { from: at, shipId }));
    const needs = Map.groupBy(known.flatMap((s) => (sales.get(s)?.sold ?? []).map(({ id, amount }) => ({ id, amount, placeId: s.spot.placeId }))), (x) => x.id);
    return [...needs].flatMap(([id, parts]) => {
      const lying = all.filter((s) => s.entryId === id);
      const away = lying.filter((s) => s.placeId && !parts.some((x) => x.placeId === s.placeId));
      let rest = total(parts, (x) => x.amount) - total(lying.filter((s) => !away.includes(s)), (s) => s.amount);
      return away.sort((a, b) => far(a) - far(b)).flatMap((s) => {
        const amount = Math.min(rest, s.amount);
        rest -= amount;
        return amount > 0 ? [{ e: entryOf(id), amount, place: s.place, system: s.system, stash: s.id, at: s.at }] : [];
      });
    });
  }

  /**
   * What to do to get to some places one after the other, and what each thing brings there. Every "Show the way" ends here, and the card over the game shows the same steps.
   * A stop is the name of a place, or { place, system } with what is done there: `sell` or `buy` (goodsOf; `rent: true` in it for a rented ship, `shop` for the counter that is wanted), `refine` ({ key, scu, method }), `job`, or nothing.
   * For somebody who mines there `how` is ship, roc or hand, and salvage for somebody who looks for a wreck. A `run` brings its own two stops, and `bought: true` says that its load lies in the hold already. `amounts` go along, and what no stop names is sold where it brings the most.
   * Things that lie elsewhere are fetched first, unless `fetch` is false.
   *
   * Each step has the number of its stop, and `lines` are what has to be said beside them. `follow` is what follow() takes to keep this way in hand: in it `pay` is what a stop brings today and
   * `top` what the best place does, so that the same way says later what a new report has changed. Nothing known: no steps, never an error.
   */
  function way(o) {
    const { stops: list, from = null, amounts = null, run: key = null, bought = false, shipId = ctx.settings.get().shipId, fetch = true } = options(o);
    const asked = (Array.isArray(list) ? list : []).map((s) => (typeof s === 'string' ? { place: s } : options(s))).filter((s) => typeof s.place === 'string' && s.place);
    const at = ctx.shop.from(from);
    const ends = typeof key === 'string' ? endsOf(key, asked, amounts, bought) : null;
    const all = (ends ?? asked).map((s) => stopOf(s, amounts, shipId));
    const known = all.filter((s) => !s.gone);
    const sales = salesOf(known, ends ? null : amounts);
    const settled = fetch === false || !!ends || known.some((s) => s.load.length || s.fetch === false);
    const load = settled ? [] : toFetch(known, sales, at, shipId);
    if (load.length) known.unshift({ ...stopOf(point(load[0]), null, shipId), load });

    let [here, first] = [at, true];
    const done = known.map((s) => {
      const visit = s.load.length ? fetchOf(s, here, shipId) : visitOf(s, sales.get(s), { here, first, shipId });
      first &&= !!s.load.length;
      here = visit.end;
      return visit;
    });
    const steps = done.flatMap((d, stop) => d.steps.map((s) => ({ ...s, stop })));
    const flights = done.flatMap((d) => d.flights);
    const seconds = steps.length && flights.every((f) => f?.seconds != null) ? total(flights, (f) => f.seconds) : null;
    return {
      steps, n: steps.length && 1, of: steps.length, seconds, jumps: seconds == null ? null : total(flights, (f) => f.jumps),
      lines: [...all.filter((s) => s.gone).map(() => ({ kind: 'gone', stop: null, text: 'This place is no longer in the data.' })), ...remarks(known, done, at, shipId)],
      title: headlineOf(steps, done.map((d) => d.stop)), stops: done.map((d) => d.stop), sum: total(done, (d) => d.stop.sum), oldest: oldestOf(done.map((d) => d.stop.oldest)),
      from: at && { ...at, short: ctx.shop.short(at.place) }, follow: steps.length ? noteOf(known, done, ends ? key : null) : null,
    };
  }

  /** One stop: the steps that lead there and those at the counter, what it brings, and where the next one begins. */
  function visitOf(s, sale, { here, first, shipId }) {
    const { spot, area } = s;
    const to = area ? pointOf(s, here, shipId) : spot;
    const p = ctx.shop.place(to);
    const kind = LANDINGS.has(p?.kind) ? p.kind : p?.pads ? 'Outpost' : null; // where somebody saw pads one lands as at an outpost
    const own = area && !area.places.some((x) => area.name.startsWith(x)); // "Aaron Halo" is the name of a belt, "ARC L1, L2 and L4" only says what belongs together
    const short = own ? area.name : to.label ?? ctx.shop.short(to.place);
    const flight = ctx.shop.flight(to, { from: here, shipId });
    const isHere = !!flight?.here;

    const line = (does, e, amount, x) => ({
      kind: does, id: e.id, name: e.name, cargo: isCargo(e), ship: e.kind === 'ship', illegal: !!e.illegal, amount, ...counterOf(x), shop: x.shop,
      price: x.price, sum: Math.round(amount * x.price), updatedAt: x.updatedAt, days: daysOf(x.updatedAt), old: !!x.old, photo: data().photos.get(x.terminalId) ?? null,
    });
    /** Where one walks at this place. With more than one counter the map of the game has to do, or the step would be a book. */
    const onFoot = (list) => { const [one, more] = [...new Map(list.map((l) => [`${l.counter} ${l.inside}`, l])).values()]; return one && !more ? { walk: wayInside({ ...one, place: to.place }), photo: one.photo, plan: planOf(to.place) } : { plan: planOf(to.place) }; };
    const sold = (sale?.sold ?? []).flatMap((x) => x.at.map(({ amount, offer }) => line('sell', entryOf(x.id), amount, offer)));
    const left = [...(sale?.left ?? [])];
    /** The best shop of this place for something to buy or to rent. */
    const taken = (does) => s[does].flatMap((g) => {
      const all = (g.e[does] ?? []).filter(s.there);
      const asked = all.filter((o) => g.shop && [o.shop, counterOf(o).counter].includes(g.shop)); // the page has named that counter already
      const x = ctx.shop.pick(asked.length ? asked : all, { from: to, shipId, ...(isCargo(g.e) ? { scu: g.amount } : { count: g.amount }) });
      if (!x && !waiting()) left.push({ id: g.e.id, name: g.e.name, kind: g.e.kind, illegal: !!g.e.illegal, amount: g.amount, why: 'no', offer: null });
      return x ? [{ g, x, line: line(does, g.e, x.load ?? g.amount, x) }] : []; // cargo comes in whole boxes
    });
    const [bought, rented] = ['buy', 'rent'].map(taken);
    const lines = { sell: sold, buy: bought.map((b) => b.line), rent: rented.map((b) => b.line) };
    const goods = Object.values(lines).flat();
    const deals = Object.keys(lines).filter((does) => s[does].length);
    /** Bought cargo has to get into the ship. */
    const loads = bought.filter((b) => b.line.cargo).map(({ g, x, line: { amount } }) => {
      const { box = null } = shipOf(shipId) ?? {};
      const boxes = x.boxes?.filter((n) => n <= (box ?? Infinity)) ?? null;
      return loadStep({ kind, walk: cargoWay(p ?? to.place), boxes: g.boxes ?? howMany(amount, boxes), loading: data().loads.has(x.terminalId) ? g.loading ?? autoLoad(amount, boxes, box) : null });
    });
    const ore = s.refine ? refineryOf(s.refine, to) : null;
    const job = typeof s.job === 'string' ? ctx.api.mission?.(s.job) ?? null : null;
    const jobs = jobSteps(job?.steps ?? [], job?.title);
    const cargo = !!ore || [...s.sell, ...s.buy].some((g) => isCargo(g.e));
    const busy = !!ore || deals.length > 0;
    const by = area && !busy && !jobs.length ? { roc: 'vehicle' }[s.how] ?? ['ship', 'vehicle', 'hand', 'salvage'].find((k) => (s.how ? k === s.how : area.groups.some((g) => g.kind === k))) ?? 'ship' : null;

    const sumOf = (does) => total(lines[does], (l) => l.sum);
    /** What is bought there, in the large line. One thing by its name: on Home that line is all there is to read about it. */
    const named = (does) => {
      const [{ e, amount }, ...more] = s[does];
      return more.length ? `${more.length + 1} things` : thingOf({ name: e.name, cargo: isCargo(e), amount: lines[does][0]?.amount ?? amount });
    };
    const what = [
      ...deals.map((does) => `${does}${does === 'sell' ? '' : ` ${named(does)}`}${sumOf(does) ? ` for ${say(sumOf(does))} aUEC${does === 'rent' ? ' a day' : ''}` : ''}`),
      ...(ore ? [`hand in ${oreWords(ore)}`] : []),
    ];
    const counters = ore ? ['refinery'] : [...new Set(goods.map((l) => l.counter).filter(Boolean))];
    const none = String(deals) === 'sell' && !ore && !sold.length && !waiting();
    const title = isHere && !busy && job ? job.title : none ? unsold({ short, kind, here: isHere, left: left[0] ?? {} }) : headline({ short, kind, first, here: isHere, what, counters, cargo });
    const lands = !isHere && (kind || busy || (by && !['ship', 'salvage'].includes(by)));
    const away = here?.system && to.system && to.system !== here.system ? ` in ${to.system}` : '';
    return {
      steps: [
        ...(isHere ? [] : goSteps(legsTo(to, area ? ctx.shop.short(to.place) : short, here, shipId).map((l, i, { length }) => (own && i === length - 1 ? { ...l, area: area.name } : l)))), ...(lands ? [landStep(kind, { stored: cargo, open: !!by })] : []),
        ...deals.flatMap((does) => [dealStep(does, lines[does], { kind, here: isHere, ...onFoot(lines[does]), why: lines[does].length || waiting() ? null : left[0]?.why ?? 'no', least: left[0]?.least }), ...(does === 'buy' ? loads : [])]),
        ...(ore ? [refineStep(ore, waySpot(p ?? to.place, 'refinery'))] : []), ...jobs, ...(by ? [rockStep(by)] : busy || jobs.length || lands ? [] : [beStep(!isHere && !!p)]),
      ],
      stop: {
        ...point(spot), placeId: spot.placeId ?? null, short, kind: p?.kind ?? null, title, here: isHere, flight, sum: sumOf('sell'), cost: sumOf('buy') + sumOf('rent'), oldest: oldestOf(goods.map((l) => l.updatedAt)), tight: !ctx.shop.lands(to, shipId), left,
        later: { title: isHere ? title : `Fly ${first ? '' : 'on '}to ${short}${away}`, text: [wayWords(flight), goods.length && `${goods.map(thingWords).join(', ')} for ${say(total(goods, (l) => l.sum))}`].filter(Boolean).join(', ') || null },
      },
      flights: [flight], sold, does: deals[0] ?? null, end: to,
    };
  }
  /** The flight in its parts between two jump tunnels. When nobody knows where it begins, only the tunnel into that star system is sure, and its gate where a list names one. */
  function legsTo(to, name, at, shipId) {
    const timed = (l) => (l?.seconds == null ? null : { seconds: l.seconds, minutes: l.seconds && Math.max(1, Math.round(l.seconds / 60)), jumps: 0, here: false });
    const gate = (system, call, l) => ({ system, call, name: `${call} (${system})`, to: { place: `${call} (${system})`, system }, flight: timed(l) }); // the map of the game leaves the star system away
    const last = (l) => ({ system: to.system, call: to.place.split(', ')[0].replace(` (${to.system})`, ''), name, to: point(to), flight: timed(l) });
    const whole = at && ctx.travel.flight(point(at), point(to), shipId);
    if (whole) return whole.legs.map((l, i, { length }) => ({ ...(i < length - 1 ? gate(l.system, l.to, l) : last(l)), skip: length > 1 && !l.distance }));
    const from = at?.system ?? ctx.shop.home();
    if (!to.system || from === to.system) return [last()];
    const [into, out] = [{ place: `${to.system} Gateway`, system: from }, { place: `${from} Gateway`, system: to.system }];
    return [ctx.shop.place(into) || ctx.travel.knows(into) ? gate(from, into.place, at && ctx.travel.flight(point(at), into, shipId)) : { system: from, skip: true }, last(ctx.travel.flight(out, point(to), shipId))];
  }
  /** The stop where things come along that lie elsewhere. It can lead to more than one place, but it counts as one. */
  function fetchOf(s, here, shipId) {
    let end = here;
    const trips = [...Map.groupBy(s.load, (g) => g.place ?? s.spot.place)].map(([place, goods]) => {
      const spot = ctx.shop.from({ place, system: goods[0].system ?? s.spot.system });
      const flight = ctx.shop.flight(spot, { from: end, shipId });
      end = spot;
      const kind = ctx.shop.place(spot)?.kind ?? null;
      return { kind, flight, step: fetchStep({ short: ctx.shop.short(spot.place), kind, flight, walk: cargoWay(ctx.shop.place(spot) ?? spot.place) }, goods.map(({ e, amount, stash = null, at = null }) => ({ kind: 'load', id: e.id, name: e.name, cargo: isCargo(e), amount, stash, at }))) };
    });
    const [{ kind, flight, step: { title } }] = trips;
    return {
      steps: trips.map((t) => t.step), flights: trips.map((t) => t.flight), sold: [], does: null, end,
      stop: { ...point(s.spot), placeId: s.spot.placeId ?? null, short: ctx.shop.short(s.spot.place), kind, title, here: !!flight?.here, flight, sum: 0, cost: 0, oldest: null, tight: !ctx.shop.lands(s.spot, shipId), left: [], later: { title, text: wayWords(flight) } },
    };
  }
  /** The ore a stop at a refinery is about, and only what can be written down of it. */
  function oreOf(x) {
    const one = typeof x === 'string' ? { key: x } : options(x);
    const key = data().ores.get(one.id)?.key ?? (typeof one.key === 'string' ? one.key : null);
    return { key, scu: above(one.scu ?? one.amount ?? one.count), method: typeof one.method === 'string' ? one.method : null };
  }
  /** What a refinery trip needs to say: the method that was chosen, else the one that gives the most back. */
  function refineryOf(x, { place }) {
    const { key, scu, ...one } = oreOf(x);
    const got = key && scu ? ctx.api.refine?.(key, scu, place.split(', ')[0]) : null;
    const m = got?.methods.find((y) => y.name === one.method) ?? got?.methods[0] ?? null;
    const sell = got?.sell && { ...point(got.sell), short: ctx.shop.short(got.sell.place), price: got.sell.price, updatedAt: got.sell.updatedAt };
    return { key, name: got?.ore.name ?? null, scu, method: m?.name ?? one.method, back: m?.back ?? null, sum: m?.refined ?? null, sell: sell ?? null };
  }

  /** What has to be said beside the steps, what keeps a ship from landing first: [{ kind, stop, text, … }] with the facts it was made from. */
  function remarks(known, done, at, shipId) {
    const lines = [];
    const tell = (kind, stop, text, facts) => lines.push({ kind, stop, text, ...facts });
    const ship = shipOf(shipId);
    for (const [i, { stop, does }] of done.entries()) {
      if (typeof known[i].job === 'string' && ctx.m.missions?.size && !ctx.m.missions.has(known[i].job)) tell('gone job', i, 'This job is not in the list any more.');
      if (stop.tight) tell('pads', i, `The pads there are reported too small for your ${ship?.name ?? 'ship'}. Look for a place to set down${does ? ` before you ${does}` : ''}.`);
      const risk = ctx.shop.watched(known[i].spot) ? riskAt(known, i) : null;
      if (risk) tell('security', i, `Security is reported there and checks ships. ${risk.fine ? `${risk.name} can cost you ${about(risk.fine)} aUEC.` : `You have ${risk.name} aboard.`}`, risk);
    }
    const tunnel = done.findIndex((d) => d.steps.some((s) => s.kind === 'jump'));
    if (tunnel >= 0) tell('module', tunnel, 'Most ships have the jump module this needs. The Aurora Mk I has none, except the LX.', { missing: !!ship && NO_JUMP_MODULE.test(ship.name) });
    for (const [i, { stop, sold }] of done.entries()) {
      const { top, pay } = known[i];
      const [best, was] = [sold.length ? sellAll(sold.map((l) => ({ id: l.id, scu: l.amount })), { from: at, shipId }).single : null, some(pay)];
      stop.top = best?.pay ?? null;
      const gap = was && stop.sum ? Math.round(stop.sum - was) : 0;
      if (gap) tell('news', i, `New report: ${stop.short} pays ${say(sold.length === 1 ? sold[0].price : stop.sum)} now, ${say(Math.abs(gap))} ${gap < 0 ? 'less' : 'more'}.`, { sum: stop.sum, was });
      const isNew = top !== undefined && (gap < 0 || best?.pay > (top ?? 0)); // only on the way. Before it they have seen the others
      if (isNew && best?.pay > ctx.shop.R.CLEARLY * stop.sum && !samePlace(stop)(best)) tell('other', i, `${best.short} pays ${sold.length === 1 ? say(best.sold[0].at[0].offer.price) : `${say(best.pay)} for all of it`}.`, { ...point(best), placeId: best.placeId, pay: best.pay });
    }
    const updatedAt = oldestOf(done.map((d) => d.stop.oldest));
    if (updatedAt != null) tell('age', null, 'Check the price before you confirm.', { updatedAt });
    return lines;
  }
  /** The illegal thing on board at this stop that costs the most: what is sold here or later, and what was bought until here. */
  function riskAt(known, i) {
    const sells = known.slice(i).flatMap((s) => s.sell).filter((g) => !known.slice(i + 1).some((s) => s.buy.some((b) => b.e === g.e)));
    const kept = known.slice(0, i + 1).flatMap((s) => s.buy).filter((g) => !known.some((s) => s.sell.some((x) => x.e === g.e)));
    const [risk = null] = [...Map.groupBy([...sells, ...kept], (g) => g.e)].map(([e, goods]) => {
      const amount = total(goods, (g) => g.amount);
      const { land = null, fine = null } = fineAt(e.name, isCargo(e) ? amount : null, known[i].spot) ?? {};
      return { id: e.id, name: e.name, amount, fine, land, illegal: !!e.illegal };
    }).filter((x) => x.fine || x.illegal).sort((a, b) => (b.fine ?? 0) - (a.fine ?? 0));
    return risk;
  }
  /** The way as follow() keeps it. The same places with the same things are the same way, whatever they bring today. */
  function noteOf(known, done, key) {
    const slim = (g) => ({ id: g.e.id, count: g.amount });
    const one = (list) => (list.length > 1 ? list : list[0]);
    const kept = known.map((s, i) => {
      const { sum: pay, top } = done[i].stop;
      const gets = [...s.buy, ...s.rent].map((g) => ({ ...slim(g), ...(g.shop && { shop: g.shop }), ...(g.rent && { rent: true }) }));
      const load = s.load.map((g) => ({ ...slim(g), place: g.place ?? s.spot.place, system: g.system ?? s.spot.system, stash: typeof g.stash === 'string' ? g.stash : null, at: g.at > 0 && Number.isFinite(g.at) ? g.at : null }));
      return {
        ...point(s.spot), ...(!i && !load.length && { fetch: false }), ...(load.length && { load }), ...(s.sell.length && { sell: one(s.sell.map(slim)), pay, top }), ...(gets.length && { buy: one(gets) }),
        ...(s.refine && { refine: oreOf(s.refine) }), ...(typeof s.job === 'string' && { job: s.job }), ...(typeof s.how === 'string' && { how: s.how }),
      };
    });
    const amounts = {};
    for (const does of ['buy', 'rent', 'sell']) for (const [id, goods] of Map.groupBy(known.flatMap((s) => s[does]), (g) => g.e.id)) amounts[id] = total(goods, (g) => g.amount); // of a run both ends are the same goods
    const ids = (x) => [x ?? []].flat().map((g) => g.id);
    const id = () => createHash('sha1').update(JSON.stringify(kept.map((s) => [s.place, s.system, ids(s.load), ids(s.sell), ids(s.buy), !!s.refine, s.job ?? null]))).digest('hex').slice(0, 12);
    return { kind: key ? 'run' : 'way', id: key ?? id(), stops: kept, amounts: Object.keys(amounts).length ? amounts : null };
  }

  // --- Prices over days ---
  const history = createHistory({ dir: ctx.dir && path.join(ctx.dir, 'history'), now: ctx.now });
  const sec = (ms) => Math.floor(ms / 1000);
  let laid = null; // the copy of the data whose price lists are in the store
  /** Lays the price lists of now over the old ones, once for each copy of the data. Says whether they brought something new. */
  function lay() {
    if (laid === ctx.m) return false;
    laid = ctx.m;
    return history.take(ctx.m.raw, { version: ctx.m.catalog.versions.game });
  }
  // Only here they are written down, never when a page asks. An open page draws its lines again.
  ctx.on('data', () => { const isNew = lay(); history.save(); if (isNew) ctx.emit('history', null); });
  /** The stores with the lists of now in them. Whether somebody has deleted the files is looked up once for a question, not for each shop. */
  function oldPrices() { lay(); return Object.fromEntries(Object.keys(LISTS).map((kind) => [kind, history.get(kind)])); }

  /** The price lists have numbers of their own for things: which thing each one is, and the numbers of a thing. */
  function numbers() {
    const all = data();
    if (all.numbers) return all.numbers;
    const { catalog, raw } = ctx.m;
    const [named, of] = [new Map(), new Map()];
    const gearIn = (r) => { const sells = (e) => (e?.sell.some((o) => o.terminalId === r.id_terminal) ? e : null); return sells(catalog.find('item', r.item_name)) ?? sells(catalog.byId.get(r.item_uuid)) ?? sells(catalog.find('commodity', r.item_name)); };
    for (const [kind, { source, thing, counts }] of Object.entries(LISTS)) {
      const seen = new Set();
      for (const r of raw[source] ?? []) {
        if (!counts(r) || seen.has(r[thing])) continue;
        const e = kind === 'gear' ? gearIn(r) : catalog.find('commodity', r.commodity_name);
        if (e) { seen.add(r[thing]); named.set(`${kind}|${r[thing]}`, e); of.set(e.id, [...(of.get(e.id) ?? []), [kind, r[thing]]]); }
      }
    }
    return (all.numbers = { named, of });
  }
  const pasts = new Map(); // shop|cargo -> what players reported there before the helper kept it, see past.js
  const refused = new Map(); // shop|cargo -> when the price site gave no answer
  const [PAST_SHOPS, PAST_AT_ONCE, PAST_KEPT, PAST_WAITS, PAST_REST] = [5, 3, 12 * 3600000, 1500, 10 * 60000];
  const cargoNumber = (e) => numbers().of.get(e?.id)?.find(([kind]) => kind === 'cargo')?.[1] ?? null;
  /** What is saved of one shop. Of a shop that is not in the store only the report of now is known. */
  function marksOf(stores, e, o, side) {
    const past = pasts.get(`${o.terminalId}|${cargoNumber(e)}`) ?? null;
    const whole = (marks, version) => ({ ...(past ? joined(marks, past) : { marks, times: null }), version, past });
    for (const [kind, thing] of numbers().of.get(e.id) ?? []) {
      const marks = stores[kind]?.shops[`${o.terminalId}|${thing}`];
      if (marks) return whole(marks, stores[kind].version);
    }
    return whole(o.updatedAt == null ? [] : [[sec(o.updatedAt), sec(o.updatedAt), side === 'sell' ? o.price : 0, side === 'buy' ? o.price : 0]], []);
  }
  /** The best offer of each place, the best place first. Old reports only where there are no others. */
  function placesFor(e, side) {
    const better = (a, b) => (side === 'sell' ? b.price - a.price : a.price - b.price) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
    const open = e[side].some((x) => !x.old) ? e[side].filter((x) => !x.old) : e[side];
    return { better, open, places: [...Map.groupBy(open, spotOf).values()].map((l) => l.sort(better)[0]).sort(better) };
  }
  /**
   * Asks the price site what was reported of a cargo before the helper kept prices, and priceDays() counts with it from then on. Only for the five best places and the one that the player pressed (`shop`, its short name):
   * neither the place of the player nor their ship has a say in it, because the site would learn of them that way. `saved`: only what is on this PC. An answer that takes long comes with the event 'history'.
   */
  async function pricePast(id, o) {
    const { side: asked, shop = null, saved = false, patience = PAST_WAITS } = options(o);
    const side = asked === 'buy' ? 'buy' : 'sell';
    const [e, none] = [entryOf(id), { asked: 0, got: 0, coming: false, error: null }];
    const thing = cargoNumber(e);
    if (thing === null) return none;
    const { places } = placesFor(e, side);
    const those = [...new Set([...places.slice(0, PAST_SHOPS), ...places.filter((x) => shop && ctx.shop.short(x.place || x.shop) === shop)])];
    const tag = ctx.m.catalog.versions.game ?? '?';
    let [got, error] = [0, null];
    const work = pool(those, PAST_AT_ONCE, async ({ terminalId }) => {
      const key = `${terminalId}|${thing}`;
      const rests = ctx.now() - (refused.get(key) ?? -Infinity) < PAST_REST;
      const page = await ctx.onDemand(`past-${terminalId}-${thing}`, { maxAge: PAST_KEPT, tag, ...((saved || rests) && { saved: true, old: true }) }, async () => {
        const rows = slimPast(await ctx.web.pricePast(terminalId, thing));
        return { rows };
      });
      if (page.data) { pasts.set(key, page.data.rows); got++; }
      if (page.error) { refused.set(key, ctx.now()); error = page.error; } else if (!rests) refused.delete(key);
    });
    let timer;
    const late = new Promise((done) => { timer = setTimeout(done, patience, true); });
    const coming = (await Promise.race([work.then(() => false), late])) === true;
    clearTimeout(timer);
    if (coming) work.then(() => ctx.emit('history', null), () => {});
    return { asked: those.length, got, coming, error };
  }
  /** Of cargo prices that were as far above the usual one of their shop: what the next report said. */
  function nextOf(store, price, usual, side) {
    const kept = (data().averages ??= {});
    const averages = () => (kept[side] ??= new Map((ctx.m.raw.uexCommodityPrices ?? []).map((r) => [`${r.id_terminal}|${r.id_commodity}`, r[`price_${side}_avg`]])));
    const got = store && whatCame(store, (key, p) => p * usual >= price * averages().get(key), side);
    return got?.of >= CASES ? got : null;
  }
  /** How long prices are kept, and how often a new report named another one: ever, and `fresh` since a moment. `ofTen`: how many of ten named the same. */
  function keptSince(known, since) {
    const stores = Object.values(known).filter(Boolean);
    const sum = (n) => stores.reduce((all, s) => all + n(s), 0);
    const [same, moved] = [sum((s) => s.same), sum((s) => s.moved)];
    const begun = Math.min(...stores.map((s) => s.since ?? Infinity));
    return { since: begun < Infinity ? begun * 1000 : null, reports: same + moved, same, moved, ofTen: same + moved >= MANY ? Math.round((10 * same) / (same + moved)) : null, fresh: { reports: sum((s) => againSince(s, since)), moved: sum((s) => movedSince(s, since).length) }, lost: history.lost };
  }
  const sinceOf = (v) => sec(some(v) ?? ctx.now() - DAY);

  /**
   * The prices of a thing over the last `days` (null: all that is kept), a line for each place: first the one that moved most, then the best, then the one right here, then by price. Times in ms.
   * `now` holds the best price against what its place usually pays (`usual`), `across` is what all places usually pay, `next` what became of prices as high as this one.
   * `from` is where the chart begins, `oldest` the first report of all, and `versions` are the new ones of the game that came since. `kept` says since when prices are kept and how often they change. It is there without a thing, too.
   * `best` is the shop that worth() names, with `guided` as there. The lines are all shops.
   */
  function priceDays(id, o) {
    const { side: asked, days: want = MONTH, from = null, since, guided: wish } = options(o);
    const side = asked === 'buy' ? 'buy' : 'sell';
    const days = want === null ? null : above(want) ?? MONTH;
    const [stores, e] = [oldPrices(), entryOf(id)];
    const none = { id: e?.id ?? null, name: e?.name ?? null, side, from: null, oldest: null, days, lines: [], best: null, guided: null, usual: null, across: null, now: null, reports: 0, next: null, versions: [], kept: keptSince(stores, sinceOf(since)) };
    if (!e) return none;
    const how = { from: ctx.shop.from(from), shipId: ctx.settings.get().shipId };
    const { better, open, places } = placesFor(e, side);
    const shops = places.map((x) => { const known = marksOf(stores, e, x, side); return { x, ...known, line: pricesOf(known.marks, side) }; }).filter((s) => s.line.length);
    if (!shops.length) return none;
    const [first, last] = [Math.min(...shops.map((s) => s.line[0][0])), Math.max(...shops.map((s) => s.line.at(-1)[1]))];
    const start = days == null ? first : Math.min(Math.max(first, sec(ctx.now()) - days * (DAY / 1000)), last);
    const lines = shops.map(({ x, marks, line, version, times, past }) => {
      const steps = stood(line, start);
      const [was, is] = [line.at(-2), line.at(-1)];
      const own = average(marks, { side, from: version.length > 1 ? version.at(-1)[0] : null }); // the first version stands for the day the helper began, no price changed with it
      return {
        placeId: ctx.shop.place(x)?.id ?? null, place: x.place, short: ctx.shop.short(x.place || x.shop), system: x.system, shop: x.shop, price: x.price, updatedAt: x.updatedAt, usual: x.usual ?? own.usual,
        change: was && is[0] >= start ? { before: was[2], after: is[2], share: is[2] / was[2] - 1, at: is[0] * 1000 } : null, reports: times ? times.filter((at) => at >= start).length : steps.reduce((n, m) => n + (m[0] === m[1] ? 1 : 2), 0), stock: past && stockOf(past.filter(([at]) => at >= start), side), marks: steps.map(([at, until, price]) => ({ at: at * 1000, until: until * 1000, price })),
      };
    });
    const [[found], guided] = ctx.shop.answers(e, [side === 'sell' ? 'best' : 'pick'], { ...how, guided: wish });
    const best = (side === 'sell' ? found?.offer : found) ?? null;
    const lineOf = (p) => { const there = p && samePlace(p); return there && lines.find((l) => there(l)); };
    const top = best && lineOf(best);
    const most = lines.filter((l) => l.change).sort((a, b) => Math.abs(b.change.share) - Math.abs(a.change.share))[0];
    const usual = top?.usual ?? null;
    const now = !usual ? null : ctx.shop.usual({ price: best.price, usual })?.way ?? 'ordinary';
    const middle = open.map((x) => x.price).sort((a, b) => a - b);
    return {
      ...none, from: start * 1000, oldest: first * 1000, lines: [...new Set([most, top, lines.find((l) => ctx.shop.flight(l, how)?.here), ...lines.sort(better)])].filter(Boolean), best: best && seen(best, { at: how.from, shipId: how.shipId }), guided,
      usual, across: side === 'sell' ? e.usualSell : middle.length >= 3 ? middle[Math.floor(middle.length / 2)] : null, now, reports: lines.reduce((n, l) => n + l.reports, 0), next: now === 'high' && best.usual ? nextOf(stores.cargo, best.price, usual, side) : null,
      versions: (shops.find((s) => s.version.length)?.version ?? []).slice(1).filter(([at]) => at >= start).map(([at, name]) => ({ at: at * 1000, name })), // the first one was there when the helper began
    };
  }

  /** Every shop with another price than at `since` (ms, else a day ago), once: what the player has, watches or put away comes first, then the largest change. `side`: what a shop pays (sell) or asks (buy). */
  function moved(o) {
    const [stores, since] = [Object.entries(oldPrices()), sinceOf(options(o).since)];
    const { pins, stash } = ctx.book.get();
    const mine = new Set([...pins, ...stash.map((s) => s.entryId), ...String(ctx.settings.get().selling ?? '').split(',').map((x) => x.split(':')[0].trim())]);
    return stores.flatMap(([kind, store]) => {
      return !store ? [] : movedSince(store, since).flatMap(({ key, side, before, after, at }) => {
        const [terminal, thing] = key.split('|');
        const e = numbers().named.get(`${kind}|${thing}`);
        const x = e?.[side].find((p) => String(p.terminalId) === terminal);
        const own = !!e && mine.has(e.id);
        if (!x || !(own || ctx.shop.allowed(e))) return [];
        return [{ id: e.id, name: e.name, side, placeId: ctx.shop.place(x)?.id ?? null, place: x.place, short: ctx.shop.short(x.place || x.shop), system: x.system, before, after, share: after / before - 1, at: at * 1000, own, illegal: !!e.illegal }];
      });
    }).sort((a, b) => b.own - a.own || Math.abs(b.share) - Math.abs(a.share) || b.at - a.at);
  }

  return { api: { shelf, worth, worthOf, offers, runs, allRuns, run, sellAll, way, priceDays, pricePast, moved }, hover: {} };
};
