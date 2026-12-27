'use strict';
const { norm } = require('../data/text');
const { wordsIn } = require('../data/search');
const { findOre, lookupSignature, nearNumbers, wrecks } = require('../data/deposits');
const { miningGear, gearFor, byHelp, refineEstimate, refineRating, refineryFor, spotsOf, oreName, rockWorth, rockValue, rockSpots } = require('../data/mining');
const { inFull } = require('../data/places');
const { comesOnce, rankJobs, claimBoard, gainsOf, titleFor, earnings, payText, missionTips, troubleOf, briefingOf, hardText, kindOf, marksOf, waitOf, canTake } = require('../data/missions');
const { stepsOf, wayWords } = require('../data/steps');
const { eventOf, spotOf } = require('../data/eligible');
const { fitOf } = require('../data/jobs');
const { isSalvageJob } = require('../data/sources');
const { slimJob, linkThings, shareOf, inOrder } = require('../data/wikelo');
const { repPlan, waysUp, labelFor } = require('../data/rep');
const { R, amount } = require('../data/worth');
const { row, options, DAY } = require('./shape');

const SALVAGE_GOODS = ['Recycled Material Composite', 'Construction Materials', 'Scrap'];
const slimDetail = (d) => ({
  ...slimJob(d), prerequisite_groups: (d.prerequisite_groups ?? []).map((g) => ({ missions: (g.missions ?? []).map((m) => ({ title: m.title })) })),
  blueprints: (d.blueprints ?? []).map((p) => ({ drop_chance_percent: p.drop_chance_percent ?? null, items: (p.items ?? []).map((i) => ({ name: i.name, uuid: i.uuid ?? null })) })),
  places: [...new Set((d.starmap_locations ?? []).map((l) => l?.name).filter(Boolean))].sort(),
});

module.exports = (ctx) => {
  /** What a list of jobs needs to say for each whether the player can take it. */
  const fits = new WeakMap(); // the checks of all jobs -> what each of them wants of the ship. Another ship makes new checks
  function fitting() {
    const checks = ctx.you.looked();
    const { ship = null } = ctx.you.me(); // the one the game names counts here too
    const known = fits.get(checks) ?? fits.set(checks, new Map()).get(checks);
    return (m) => known.get(m.uuid) ?? known.set(m.uuid, fitOf(m, ship)).get(m.uuid);
  }
  function forYou() {
    const [checks, { did }, hourOf] = [ctx.you.looked(), ctx.you.me(), ctx.next.hours()];
    const hour = (m) => { const h = hourOf(m); return { ...h, rank: h.perHour && h.perHour / (h.own ? 1 : R.CLEARLY) }; }; // a job in another star system has to bring clearly more to stand before one in the own
    return { look: (m) => checks.get(m.uuid), opens: (id) => ctx.you.opens(id).count, isDone: (id) => did.has(id), hour, fit: fitting() };
  }

  /** The flight to a place of which only the name is known. The map wants what is around it too. Without `from` it starts where the player is. */
  function flightTo(name, system, from) {
    const p = ctx.shop.place({ place: name, system });
    return ctx.shop.flight({ place: p ? inFull(p) : name, system, placeId: p?.id ?? null }, { from });
  }
  /** One of the star systems, or nothing for all of them. */
  const systemOf = (name) => (typeof name === 'string' ? name : '');
  const systemHere = (from) => ctx.shop.from(from)?.system ?? ctx.shop.home();

  // --- Mining ---
  const oreBy = (key) => ctx.m.ores.find((o) => o.key === key) ?? null;
  const entryOf = (o) => ctx.m.catalog.byId.get(o.entryId) ?? null;
  const HOUR = 3600000;
  let sold = { of: null };
  /**
   * A function that gives the offer that counts for an ore, once it is refined: in the one star system that was asked for, else as worth() has it, also while "Guide me" is on. A gem is sold as it is.
   * Its `guided` names the own star system where that gave another answer. Several lists ask for the same ores, so each is worked out once, until the prices, the hour, the place, the ship or the guide change.
   */
  function buyers({ system = '', from = null, guided } = {}) {
    const hour = Math.floor(ctx.now() / HOUR);
    if (sold.of !== ctx.m || sold.hour !== hour) sold = { of: ctx.m, hour, by: new Map() };
    const key = JSON.stringify([system, ctx.shop.from(from), ctx.shop.home(), ctx.settings.get().shipId, !system && ctx.shop.nearby({ guided, from })]);
    const known = sold.by.get(key) ?? sold.by.set(key, new Map()).get(key);
    function ask(x) {
      if (system) return { offer: ctx.shop.best(entryOf(x), { only: system, from })?.offer ?? null, guided: null };
      const [[got], own] = ctx.shop.answers(entryOf(x), ['best'], { from, guided });
      return { offer: got?.offer ?? null, guided: own };
    }
    const of = (x) => known.get(x.key) ?? known.set(x.key, ask(x)).get(x.key);
    return Object.assign((x) => of(x).offer, { guided: (x) => of(x).guided });
  }
  /** Where most of an ore is and what 1 SCU of it brings, in one star system or anywhere. The two can lie far apart, so the shop names a star system of its own. */
  function bestOf(x, system, offer) {
    const [top] = findOre(ctx.m.areas, x.key, { system: system || null });
    const { price = null, updatedAt = null, place = null, system: placeSystem = null, short = null, days = null, flight = null } = offer ?? {};
    return top || offer ? { area: top?.area ?? null, system: top?.system ?? null, share: top?.share ?? null, price, updatedAt, place, placeSystem, short, days, flight } : null;
  }
  function ores(o) {
    const { q = '', method = '', system: asked = '', guided } = options(o);
    const [words, system] = [wordsIn(q), systemOf(asked)];
    const anywhere = buyers({ guided });
    const there = system ? buyers({ system }) : anywhere;
    return ctx.m.ores.filter((x) => (!method || x.methods.includes(method)) && words.every((w) => norm(`${x.name} ${x.refinedName ?? ''}`).includes(w))).map((x) => ({
      key: x.key, name: x.name, refinedName: x.refinedName, entryId: x.entryId, rawId: x.rawId, refinedId: x.refinedId, piece: x.piece, methods: x.methods, tier: x.tier, signature: x.signature, volatility: x.volatility,
      rawPrice: x.rawPrice, rawAt: x.rawAt, refinedPrice: anywhere(x)?.price ?? null, refinedAt: anywhere(x)?.updatedAt ?? null, guided: anywhere.guided(x), best: bestOf(x, system, there(x)),
    })).filter((x) => !system || x.best?.area).sort((a, b) => (b.refinedPrice ?? -1) - (a.refinedPrice ?? -1) || a.name.localeCompare(b.name));
  }
  const daysOf = (t) => (t == null ? null : Math.max(0, Math.floor((ctx.now() - t) / DAY)));
  /** Everyone who buys a thing, the best first. A report that doesn't count any more, since it is old or the shop is full, stands behind the others. `tight`: the ship finds no pad there. */
  function sellers(list, system) {
    const offers = (list ?? []).filter((s) => !system || s.system === system);
    const counted = new Set(ctx.shop.counted(offers));
    const tie = ctx.shop.tie();
    return offers.map((s) => ({ ...s, flight: ctx.shop.flight(s), days: daysOf(s.updatedAt), short: ctx.shop.short(s.place || s.shop), tight: !ctx.shop.lands(s), counts: counted.has(s) })).sort((a, b) => b.counts - a.counts || b.price - a.price || tie(a, b));
  }
  /**
   * One ore. `spot` is where most of it is in the star system that was asked for, else in the one of the player, else anywhere, and `go` where to fly: never to a moon that boils.
   * `sells` are all who buy it in that star system, or the five best anywhere when none was asked for. `rawSells` are all who buy it as it comes out of the rock.
   */
  function ore(key, o) {
    const x = oreBy(key);
    if (!x) return null;
    const { system: asked, guided } = options(o);
    const system = systemOf(asked);
    const entry = entryOf(x);
    const offer = buyers({ guided });
    const spots = [system || systemHere(), ...(system ? [] : [null])].map((where) => spotsOf(ctx.m.areas, x.key, { system: where, flight: flightTo })).find((list) => list.length) ?? [];
    const sells = sellers(entry?.sell, system);
    return {
      ...x, refinedPrice: offer(x)?.price ?? null, guided: offer.guided(x), best: bestOf(x, system, (system ? buyers({ system }) : offer)(x)), spot: spots[0] ?? null, go: spots.find((s) => !s.hot) ?? null,
      found: findOre(ctx.m.areas, x.key), sells: system ? sells : sells.slice(0, 5), rawSells: sellers(x.rawSells), usedIn: ctx.m.uses.get(norm(x.refinedName ?? x.name))?.list.length ?? 0,
    };
  }
  function areas(o) {
    const { q = '', system = '', kind = '', guided } = options(o);
    const words = wordsIn(q);
    const offer = buyers({ guided });
    const pays = (key) => { const x = oreBy(key); return x && offer(x)?.price; };
    return ctx.m.areas.filter((a) => (!system || a.system === system) && (!kind || a.groups.some((g) => g.kind === kind))
      && words.every((w) => norm([a.name, a.parent, ...a.places, ...a.groups.flatMap((g) => g.items.map((i) => i.name))].join(' ')).includes(w)))
      .map((a) => ({ ...a, worth: rockValue(a.groups.filter((g) => g.kind === 'ship').flatMap((g) => g.items), pays) }));
  }
  /** What a ROC holds, in SCU. */
  const rocHold = () => ctx.m.catalog.list.find((e) => e.kind === 'ship' && e.name === 'ROC')?.ship?.ore || null;
  /** Which ore pays most for the time, `how` a player mines: ship, roc, hand or plants. For a ROC `full` is what it brings once it holds no more. `other` is the best buyer anywhere of what nobody in the chosen star system buys. */
  function worthTheTime(how, system, o) {
    const where = systemOf(system);
    const { guided } = options(o);
    const hold = how === 'roc' ? rocHold() : null;
    const [offer, anywhere] = [buyers({ system: where, guided }), buyers({ guided: false })];
    const other = (x) => { const s = where && !offer(x) ? anywhere(x) : null; return s && { price: s.price, short: s.short, place: s.place, system: s.system, updatedAt: s.updatedAt }; };
    return rockWorth(ctx.m.ores, ctx.m.areas, { how, system: where || null, offer, other, flight: flightTo }).map((r) => ({ ...r, guided: offer.guided(r), hold, full: hold && r.best ? Math.round(hold * r.best.price) : null }));
  }
  /** Where to look for rocks. With a star system chosen its own best price counts for each find, and one from elsewhere only where nobody there buys it. `soldIn` names another star system when nobody in the chosen one buys any of the finds. */
  function spots(how, system, o) {
    const where = systemOf(system);
    const [offer, there] = [buyers(options(o)), where ? buyers({ system: where }) : null];
    const rows = rockSpots(ctx.m.areas, { how, system: where || null, flight: flightTo, ore: (key) => { const x = oreBy(key); return x && { name: oreName(x), offer: there?.(x) ?? offer(x) }; } });
    return rows.map((r) => {
      const paid = r.finds.filter((f) => f.price != null).map((f) => oreBy(f.key));
      return { ...r, soldIn: there && paid.length && !paid.some(there) ? offer(paid[0]).system : null };
    });
  }
  const BUSY = { percent: 100, days: 14 }; // a refinery that players reported as fuller than this adds to its fee. What was seen longer ago says little about today
  /**
   * One load of one ore through every refining method. `station` is the one that was asked for, else a good one nearby (`best`). `sell` is where to take what comes back by the first method: the place that worth() names for exactly that much,
   * `sum` what it pays for the part it has room for, and `guided` as there. Each method has the same for what it leaves. Every refinery stands in `stations`, the one that gives the most back first.
   * `from` is where all flights start, as in worth(): without it where the player is. `guided` goes before the switch, too.
   */
  function refine(key, scu, station, o) {
    const { from, guided: wish } = options(o);
    const x = oreBy(key);
    const load = amount(scu);
    if (!x || !load) return null;
    const stations = x.refineries.map((r) => ({
      ...r, short: ctx.shop.short(r.station), flight: flightTo(r.station, r.system, from), busy: r.used > BUSY.percent && r.usedAt != null && ctx.now() - r.usedAt <= BUSY.days * DAY,
    })).sort((a, b) => b.bonus - a.bonus || ctx.shop.wayCost(a.flight) - ctx.shop.wayCost(b.flight) || a.station.localeCompare(b.station));
    const own = refineryFor(stations, { system: systemHere(from), flight: (r) => r.flight });
    const name = station?.station ?? station;
    const at = stations.find((r) => r.station === name || r.short === name) ?? own;
    const entry = entryOf(x);
    const paid = new Map(); // the methods leave one of three amounts
    const sells = (much) => paid.get(much) ?? paid.set(much, ctx.shop.answers(entry, ['best'], { from, guided: wish, scu: much })).get(much);
    const left = refineEstimate(x, { scu: load, bonus: at?.bonus ?? 0 }).back; // the best method, also as long as the list of them is missing
    const [[got], guided] = sells(left);
    const sell = got?.offer ?? null;
    const ore = { key: x.key, name: x.name, refinedName: x.refinedName, rawId: x.rawId, refinedId: x.refinedId, rawPrice: x.rawPrice, rawAt: x.rawAt, refinedPrice: sell?.price ?? null, volatility: x.volatility };
    const methods = (ctx.m.raw.uexRefineryMethods ?? []).map((m) => {
      const rating = refineRating(m);
      return { name: m.name, ...rating, ...refineEstimate(ore, { scu: load, rating: rating.yield, bonus: at?.bonus ?? 0, sum: (back) => sells(back)[0][0]?.offer.sum ?? null }) };
    }).sort((a, b) => b.yield - a.yield || a.cost - b.cost || b.speed - a.speed);
    return { ore, scu: load, station: at, best: !!at && at === own, stations, methods, back: methods[0]?.back ?? null, sum: methods[0]?.refined ?? null, sell, guided };
  }

  /** Where to buy a thing of the catalog: `offer`, or null, and `guided` as in worth().buy. */
  function shopFor(id, { guided: wish } = {}) {
    const [[offer = null], guided] = ctx.shop.answers(ctx.m.catalog.byId.get(id), ['pick'], { guided: wish });
    return { offer, guided };
  }
  const allGear = (o) => miningGear(ctx.m.raw, ctx.m.catalog).map((g) => ({ ...g, ...shopFor(g.entryId, options(o)) }));
  /**
   * What helps against a problem with a rock: heat, jumpy, zone, weak or waste. `ship` is roc, small (a Prospector or a Golem) or mole, and `kind` laser or module. For a salvage ship no problem is asked for:
   * there the module that keeps the most of the hull stands first, and of two that keep as much the faster one.
   */
  function helpers(ship, problem, kind = 'laser', o) {
    return ship === 'salvage' ? scrapers(options(o)) : gearFor(miningGear(ctx.m.raw, ctx.m.catalog), { ship, problem, kind: kind ?? 'laser', shop: (g) => shopFor(g.entryId, options(o)) });
  }

  // --- Salvage ---
  const pullsBoxes = (e) => /tractor/i.test(`${e.component.subType ?? ''} ${e.name}`) || e.stats.some((s) => s.key === 'force'); // the game files tractor beams under salvage heads, and one that goes in a scraper's slot under modules
  function scrapers(o) {
    const stat = (e, key) => e.stats.find((s) => s.key === key) ?? null;
    return ctx.m.catalog.list.filter((e) => e.component?.type === 'SalvageModifier' && !pullsBoxes(e) && stat(e, 'efficiency')).map((e) => {
      const { key, label, value, unit } = stat(e, 'efficiency');
      return { name: e.name, kind: 'module', size: e.size, entryId: e.id, effect: `${label} ${value}${unit}`, key, label, value: `${value}${unit}`, strong: value, bad: [], also: [], speed: stat(e, 'speed')?.value ?? null, width: stat(e, 'radius')?.value ?? null, ...shopFor(e.id, o) };
    }).sort((a, b) => !a.offer - !b.offer || b.strong - a.strong || (b.speed ?? 0) - (a.speed ?? 0) || byHelp(a, b));
  }
  /** What a wreck is stripped for. `best` is the shop of the one rule. In `sellAt` it stands before all others that buy it, without those that have no pad for the ship as long as there is another. */
  function stripped(e, o) {
    const [[got], guided] = ctx.shop.answers(e, ['best'], o);
    const best = got?.offer ?? null;
    const all = sellers(e.sell);
    const open = all.filter((s) => !s.tight);
    const isBest = (s) => s.terminalId === best?.terminalId;
    const r = row(e);
    return { ...r, sell: best ?? r.sell, best, guided, sellAt: (open.length ? open : all).sort((a, b) => isBest(b) - isBest(a)) };
  }
  function salvage(o) {
    const { system = '', by = 'pay', legalOnly, mine = '', guided } = options(o);
    const legal = ctx.shop.legalOnly(legalOnly);
    const list = ctx.m.catalog.missions.filter(isSalvageJob);
    const you = forYou();
    const claims = rankJobs(list.filter((m) => m.cost > 0), { by: 'name', system: system || null, legalOnly: legal, mine, limit: 40, byName: true, apart: (m) => m.board, ...you }); // one is on sale in the mobiGlas, one of the same name in a Guild Hall
    const parts = ctx.m.catalog.list.filter((e) => e.component && ['SalvageModifier', 'SalvageHead'].includes(e.component.type));
    return {
      areas: wrecks(ctx.m.areas, { system: system || null }), jobs: rankJobs(list, { by, system: system || null, legalOnly: legal, mine, limit: 60, byName: true, ...you }),
      claims: claimBoard(claims.rows, systemHere()), claimsUnread: claims.unread,
      goods: SALVAGE_GOODS.map((n) => ctx.m.catalog.find('commodity', n)).filter(Boolean).map((e) => stripped(e, { guided })),
      parts: parts.map((e) => ({ ...row(e), ...shopFor(e.id, { guided }), stats: e.stats, isHead: e.component.type === 'SalvageHead', pulls: pullsBoxes(e) })).sort((a, b) => a.isHead - b.isHead || a.name.localeCompare(b.name)),
    };
  }

  // --- Missions ---
  /** Where a job is taken: in the mobiGlas, from the board of a Guild Hall, from a notice board, or on the spot. */
  const atOf = (m) => m.board ?? (spotOf(m) ? 'spot' : 'mobi');
  /**
   * The list of jobs, one row for each name. `mine` is one of the tabs: can, near, ask (what hangs on something they could tell), or nothing for all. `asks` and `now` count as openers() does, null where no job asks for this one. `rest` keeps the jobs without the number of the order, after the others. `at` is where they are taken (see atOf),
   * and `show` one of new and off. The jobs of an event are only there while the player said that it runs, or with `events`. What breaks the law stays out by the setting, unless `legalOnly` says something else.
   */
  function missions(o) {
    const { q = '', by = 'pay', system = '', type = '', legalOnly, blueprintsOnly = false, solo = false, minutes = '', events = false, show = '', at = '', rest = false, mine = '', limit = 100 } = options(o);
    const legal = ctx.shop.legalOnly(legalOnly);
    const { missions: always, events: atTimes, older, off } = ctx.m.catalog;
    const asked = wordsIn(q).length > 0;
    const where = typeof at === 'string' ? at : '';
    const running = ctx.you.running();
    const every = show === 'off' ? off : [...always, ...atTimes.filter((m) => events || asked || running.has(eventOf(m).name)), ...(asked ? [...older, ...off] : [])]; // what nobody can take right now is still worth finding by name
    const pool = every.filter((m) => (!blueprintsOnly || m.hasBlueprints) && (show !== 'new' || m.isNew) && (!where || atOf(m) === where));
    const list = rankJobs(pool, {
      query: q ?? '', by, system: system || null, type: type || null, legalOnly: legal, solo, minutes: Number(minutes) || null, mine, limit: limit >= 0 ? limit : 100, byName: true, whole: !!rest || show === 'new' || show === 'off', eventsLast: asked && !events, ...forYou(),
    });
    const asked1 = (r) => (r.opens ? ctx.next.asked(r.uuid) : { asks: null, now: null });
    return { ...list, rows: list.rows.map((r) => ({ ...r, ...asked1(r), at: atOf(ctx.m.missions.get(r.uuid)) })), types: [...new Set(always.map(kindOf).filter(Boolean))].sort() };
  }
  /** The jobs that share the name of this one, of those that are as good as it is: on offer, from the old list, or switched off. */
  const versionsOf = (m) => ctx.you.named(m.uuid).filter((x) => !x.off === !m.off && !x.older === !m.older);
  /** The other star systems in which the player finds a job of this name, as `also` in the list. */
  const alsoIn = (m) => [...new Set(versionsOf(m).filter((x) => !x.illegal || m.illegal || !ctx.shop.legalOnly()).flatMap((x) => x.systems))].filter((s) => !m.systems.includes(s));
  const jumpWords = (n) => (n === 1 ? 'one jump away' : `${n} jumps away`);
  /** One job. `opens` counts all that name it as a condition, of which `asks` can still be reached and `now` are open as soon as it is done: `rows` are those `asks` counts, what opens right away first. `perHour` and `way` are those of the list, `steps` say how it goes, and `why` what it needs that the ship can't do. */
  function mission(uuid) {
    const m = ctx.m.missions.get(uuid);
    if (!m) return null;
    const { net, about, rough } = earnings(m);
    const check = ctx.you.check(m);
    const marks = marksOf(m);
    const { asks, now, jobs } = ctx.you.askedBy(uuid, { legalOnly: ctx.shop.legalOnly() });
    const hour = ctx.next.hours()(m);
    const { box, why, unknown: unknownBox, unknownKit } = fitting()(m);
    /** The flight to a place the job names. Of its star systems the one that is nearest and has it. */
    function fly(name, system) {
      const [f] = (system ? [system] : m.systems).map((s) => flightTo(name, s)).filter((x) => x?.seconds != null).sort((a, b) => ctx.shop.wayCost(a) - ctx.shop.wayCost(b));
      return f ? { words: wayWords(f), seconds: f.seconds } : null;
    }
    const { steps } = stepsOf(m, { fight: marks.fight, tool: check.checks.find((c) => c.kind === 'tool')?.text ?? null, mine: systemHere(), fly, away: () => (hour.way?.jumps ? jumpWords(hour.way.jumps) : null) });
    return {
      uuid, title: titleFor(m), description: briefingOf(m), from: m.faction ?? m.giver ?? null, type: kindOf(m), group: m.board ? null : m.group ?? null, at: atOf(m), pay: payText(m), net, about, rough, minutes: m.minutes ?? null, ...hour,
      again: comesOnce(m) || m.off || m.older ? null : waitOf(m), systems: m.systems, also: alsoIn(m), variants: versionsOf(m).length, illegal: m.illegal, cost: m.cost || null,
      rep: gainsOf(m).map((r) => ({ faction: r.faction, label: labelFor(r.scope ?? ''), amount: r.amount, track: trackBy(`${r.faction}|${r.scope}`)?.id ?? null })), tips: missionTips(m), trouble: troubleOf(m), url: m.url ?? null, isTrade: ctx.m.trades.some((t) => t.uuid === uuid),
      ...marks, event: m.event ? eventOf(m).name : null, hard: hardText(m.hard), check, steps, box, why, unknownBox, unknownKit, opens: { count: ctx.you.opens(uuid).count, rows: jobs(), asks, now }, did: ctx.you.me().did.has(uuid),
    };
  }
  /** Blueprints a job can hand out, as the newest patch has it. */
  const poolsOf = (uuid) => Object.values(ctx.m.update?.pools ?? {}).flatMap((p) => p.jobs.filter(([id]) => id === uuid).map(([, chance]) => ({
    drop_chance_percent: chance, items: p.blueprints.map((id) => ctx.m.catalog.blueprints.get(id)).filter(Boolean).map((b) => ({ name: b.name, uuid: b.outputUuid })),
  })));
  /** Blueprint pools, what unlocks it, where it runs. From the mission's own record, fetched on first look. With `saved` nobody is asked for it, and `unasked` tells whether there would be something to ask for. */
  async function missionMore(uuid, saved = false) {
    const m = ctx.m.missions.get(uuid);
    if (!m) return null;
    // The wiki has no page for a job it doesn't know yet.
    const got = m.isNew ? { data: null, error: null } : await ctx.onDemand(`mission-${uuid}`, { maxAge: 90 * DAY, tag: ctx.wikiTag(), saved }, async () => slimDetail(await ctx.web.wikiDetail('missions', uuid)));
    const newest = poolsOf(uuid);
    const trade = m.isNew ? ctx.m.raw.wikiJobs?.[uuid] : null;
    const d = got.data || newest.length || trade ? { ...got.data, ...trade, ...(newest.length ? { blueprints: newest } : {}) } : null;
    const have = new Set(ctx.book.get().owned);
    const item = (i) => { const e = ctx.m.catalog.byId.get(i.uuid) ?? ctx.m.catalog.find('item', i.name); return { name: i.name, entryId: e?.id ?? null, blueprintId: e?.blueprintId ?? null, owned: have.has(e?.blueprintId) }; };
    return {
      uuid, tips: missionTips(m, d), pools: (d?.blueprints ?? []).map((p) => ({ chance: p.drop_chance_percent, items: p.items.map(item) })),
      ...linkThings(d, ctx.m.catalog), places: d?.places ?? [], error: got.error, unasked: saved && !m.isNew && !got.data,
    };
  }

  // --- Reputation ---
  const trackBy = (id) => ctx.m.tracks.find((t) => t.id === id) ?? null;
  const { standing } = ctx.you;
  const repTracks = () => ctx.m.tracks.map((t) => {
    const known = standing(t.id);
    return { id: t.id, faction: t.faction, label: t.label, published: t.published, jobs: t.jobs, members: t.members, lawful: t.lawful, description: t.description, hq: t.hq, ranks: t.ranks, rep: known, rank: known == null ? null : t.ranks.filter((r) => r.min <= known).at(-1) ?? null, below: t.below ?? null, next: t.ranks.find((r) => r.min > (known ?? 0)) ?? null };
  });
  function plan(id, o) {
    const t = trackBy(id);
    if (!t) return null;
    const legalOnly = ctx.shop.legalOnly(options(o).legalOnly);
    const got = repPlan(t, ctx.m.catalog.missions, { rep: standing(id) ?? 0, look: ctx.you.looker(), ...options(o), legalOnly });
    return { ...got, first: got.next && standing(id) >= 0 && standing(id) != null && !waysUp(got).length ? opening(got.jobs, legalOnly) : null, mine: standing(id), id, faction: t.faction, label: t.label };
  }
  /** Where no open job leads up: the open one of the list that the most others wait for, as openers() counts them. */
  function opening(jobs, legalOnly) {
    const asks = new Map(ctx.api.openers({ legalOnly }).map((x) => [x.title, x.asks]));
    const open = jobs.filter((j) => canTake(j) && asks.has(j.title)).map((j) => ({ uuid: j.uuid, title: j.title, asks: asks.get(j.title) }));
    return open.sort((a, b) => b.asks - a.asks || a.title.localeCompare(b.title))[0] ?? null;
  }

  // --- Wikelo ---
  /** How much of a thing the player has written down, in all places together. */
  function written() {
    const have = Map.groupBy(ctx.api.stash(), (s) => s.entryId ?? norm(s.what));
    return (w) => (have.get(w.entryId ?? norm(w.name)) ?? []).reduce((n, s) => n + s.amount, 0);
  }
  /** Where to buy what he wants. Null when no shop sells it, and when nobody can tell what it costs: some things he counts in pieces and the shops sell by weight. */
  function toBuy(w, { guided: wish } = {}) {
    const e = ctx.m.catalog.byId.get(w.entryId);
    const much = e?.kind === 'commodity' ? w.scu ?? (e.piece ? w.count * e.piece : null) : w.count;
    const [[offer = null], guided] = much > 0 && ctx.shop.allowed(e) ? ctx.shop.answers(e, ['pick'], { amount: much, guided: wish }) : [[], null];
    return { offer, guided };
  }
  /** Wikelo's trades are jobs too, so they are checked like them. `order` counts from the nearest one on (see inOrder), `have` is what is written down of a thing, in the stash or in the `goal` that was made from the trade, `offer` where to buy it, and `sum` what all things for a trade cost in the shops. */
  function trades(o) {
    const checks = ctx.you.looked();
    const { did } = ctx.you.me();
    const stashed = written();
    return inOrder(ctx.m.trades.map((t) => {
      const { can, miss } = checks.get(t.uuid);
      const goal = ctx.madeFrom('wikelo', t.uuid);
      const typed = (w) => goal?.steps.find((s) => s.text === w.name && s.need != null)?.have ?? 0;
      const wants = t.wants.map((w) => ({ ...w, have: Math.max(stashed(w), typed(w)), ...toBuy(w, options(o)) }));
      const sum = wants.length && wants.every((w) => w.offer) ? wants.reduce((n, w) => n + w.offer.cost, 0) : null;
      return { ...t, wants, can, miss, did: did.has(t.uuid), opens: ctx.you.opens(t.uuid).count, share: shareOf(wants), sum, goal: goal?.id ?? null };
    }));
  }

  return {
    api: {
      ores, ore, areas, refine, rockWorth: worthTheTime, spots, signature: (n) => lookupSignature(ctx.m.areas, n), nearNumbers: (n) => nearNumbers(ctx.m.areas, n), miningGear: allGear, gearFor: helpers,
      salvage, missions, mission, missionMore, repTracks, repPlan: plan, wikelo: trades,
    },
  };
};
