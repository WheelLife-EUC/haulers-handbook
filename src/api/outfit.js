'use strict';
// Ships, their parts, gear and packing: what fits, what is better, where to get it, make it or buy it.
// Which shop it is decides ctx.shop, what fits a slot ctx.hangar (api/ships.js). The rules themselves stand in data/ships.js, data/kit.js and data/blueprints.js.
const { stockOf, planOf, sumsOf, middle, beside, LABELS, ridesOf } = require('../data/ships');
const { smallKind, packing: packed, oneShop, onePlace, swapped, colorOf, reasonOf, suitOf, litersOf, CURES, TROUBLES, DRUG_LIMIT, TOOLS, TIPS, FROM_THE_START } = require('../data/kit');
const { howToGet: wayOf, makeOrBuy: weigh, asGood, droppedBy, REWARD } = require('../data/blueprints');
const { R, amount } = require('../data/worth');
const { titleFor, kindOf, marksOf } = require('../data/missions');
const { goalGiving } = require('../data/goals-builtin');
const { whatIs, plainType } = require('../data/labels');
const { norm } = require('../data/text');
const { wordsIn } = require('../data/search');
const { row, options, bestOf, SIDE } = require('./shape');

/** The kinds of work somebody may want a ship for, in the order of the tiles, and what else goes by that name. */
const WORKS = ['mining', 'salvage', 'rescue', 'hauling', 'ship combat', 'racing'];
const SAME_WORK = { fighting: 'ship combat', trading: 'hauling', refueling: 'refuel' };
const BY_ROLE = ['racing', 'refuel']; // no guide has a kind for these, but the price site marks the ships
/** What a player can pick a part from: [heading, its kinds with the words for several of them]. The first one holds the parts of ships. */
const SLOTTED = new Set(Object.keys(LABELS).map(plainType)); // the kinds whose slots a ship names
const HEAPS = [
  ['Ship guns and parts', [
    ['Ship gun', 'Guns'], ['Shield', 'Shields'], ['Power plant', 'Power plants'], ['Cooler', 'Coolers'], ['Quantum drive', 'Quantum drives'], ['Radar', 'Radars'], ['Missile', 'Missiles'], ['Missile rack', 'Missile racks'], ['Turret', 'Turrets'],
    ['Mining laser', 'Mining lasers'], ['Mining module', 'Mining modules'], ['Salvage head', 'Salvage heads'], ['Scraper module', 'Scraper modules'], ['Tractor beam', 'Tractor beams'], ['Bomb rack', 'Bomb racks'], ['Bomb', 'Bombs'], ['Life support', 'Life support'],
    ['EMP', 'EMP'], ['Quantum enforcement', 'Quantum enforcement'], ['Flight blade', 'Flight blades'], ['Jump module', 'Jump modules'], ['Ship module', 'Ship modules'], ['External fuel tank', 'Fuel tanks'], ['Docking collar', 'Docking collars'], ['Gadget', 'Mining gadgets'],
  ]],
  ['Knives, grenades, flares', [['Knife', 'Knives'], ['Grenade', 'Grenades'], ['Flare', 'Flares and light sticks']]],
  ['Sights, barrels, lights, magazines', [['Magazine', 'Magazines'], ['Sight', 'Sights'], ['Barrel', 'Barrels'], ['Light', 'Lights and lasers']]],
  ['Gadgets for mining', [['Gadget', 'Mining gadgets']]],
];

const without = (o, key) => { const { [key]: _, ...rest } = o; return rest; };

module.exports = (ctx) => {
  const thing = (id) => (typeof id === 'string' ? ctx.m.catalog.byId.get(id) ?? null : null);
  const shipBy = (id) => { const e = thing(id); return e?.kind === 'ship' ? e : null; };
  const money = () => ctx.coach.player().money;
  const pick = (x, o) => ctx.hangar.pick(x, o);
  /** The star system that answers alone as long as it has something: while the guide is on, or while nobody knows where the player is. */
  const homeOf = (only) => only ?? (ctx.shop.from() ? null : ctx.shop.home());
  const guide = (o, ask, gist) => ctx.hangar.guide(o, ask, gist);
  const changed = (answer) => { ctx.emit('book', null); return answer; };

  // --- One ship: what is in it, what is better, what it can do ---

  /** What to change on a ship first, and what it can do as a whole (`sums`): with the parts it has, and in each change what it would do with that one. `also` comes after all `changes`: parts that are only better in another number than the first. The first look at a ship asks the wiki. With `saved` nobody is asked, and `unasked` tells whether there would be something to ask for. */
  async function shipPlan(shipId, o) {
    const e = shipBy(shipId);
    if (!e) return null;
    const saved = options(o).saved === true;
    const got = e.ship ? await ctx.hangar.load(e.id, saved) : null;
    const slots = got?.data?.slots ?? [];
    const rented = ctx.book.get().rented.includes(e.id);
    const groups = ctx.hangar.groupsOf(e.id, slots);
    const plan = guide(o, (only) => planOf(groups, { pick: (x, how) => pick(x, { ...how, only }), money: money(), takes: ctx.hangar.takes }), (p) => [...(p.changes.length ? p.changes : p.also), p.next].map((c) => c && [c.id, c.offer.place]));
    const part = new Map(groups.flatMap((g) => g.slots.map((id) => [id, g.part])));
    const { guns, turrets, shield, missiles } = { ...got?.data?.extras, ...e.ship };
    const stock = new Map(slots.map((s) => [s.id, stockOf(s, ctx.m.catalog)]));
    const sums = (c) => sumsOf(slots.map(({ id, type, crew }) => ({ id, type, crew, stock: stock.get(id), part: c?.slots.includes(id) ? thing(c.id) : part.get(id) })), { guns, turrets, shield, missiles });
    const after = (c) => c && { ...c, sums: sums(c) };
    return {
      ship: { id: e.id, name: e.name }, rented, loaded: !!got?.data, unasked: saved && !!got && !got.data, error: got?.error ?? null, ...(rented ? { groups: plan.groups.map((g) => ({ ...g, best: null })), changes: [], next: null, trade: null, also: [], guided: null } : { ...plan, changes: plan.changes.map(after), next: after(plan.next), also: plan.also.map(after) }),
      sums: sums(), claim: e.ship?.claim ?? null,
    };
  }

  // --- Which ship next ---

  /** Better than the own ship at this work? For fighting only what is made for nothing else. */
  const BETTER = { hauling: (x, own) => (x.ship.cargo ?? 0) > (own.cargo ?? 0), mining: (x, own) => (thing(x.ship.id).ship?.ore ?? 0) > (thing(own.id).ship?.ore ?? 0), 'ship combat': (x) => x.kinds.length === 1 };
  let told = { of: null };
  /** The ships a guide names and what each opens. That stands in its texts, so it is read once for each set of data. */
  function ofGuide() {
    if (told.of !== ctx.m) told = { of: ctx.m, rows: ctx.api.coachShips().rows.flatMap(({ id, opens, why, kinds, crew, rentFirst }) => { const e = shipBy(id); return e ? [{ e, opens, why, kinds, crew, rentFirst }] : []; }).sort((a, b) => a.e.name.localeCompare(b.e.name)) };
    return told.rows;
  }
  /** The same with the shops that answer now. */
  const named = (only) => ofGuide().map(({ e, ...x }) => ({ ship: ctx.hangar.row(e, undefined, only), ...x }));
  const does = (x, work) => (BY_ROLE.includes(work) ? x.ship.roles.includes(work) : x.kinds.includes(work) || (work === 'hauling' && x.kinds.includes('trading')));

  /** Rent it, buy it, or save up for it. Null when no dealer has it. */
  function way(ship, have) {
    const [rent, buy] = [ship.rentPick, ship.buyPick].map((o) => (o && ctx.shop.sells(o) ? o : null));
    const paid = (o) => o && (have == null || o.cost <= have);
    if (paid(rent)) return { kind: 'rent', offer: rent, short: null };
    if (paid(buy)) return { kind: 'buy', offer: buy, short: null };
    const [least] = [rent, buy].filter(Boolean).sort((a, b) => a.cost - b.cost);
    return least ? { kind: 'save', offer: least, short: least.cost - have } : null;
  }
  const HOW = ['rent', 'buy', 'save'];
  const asks = (o) => o.cost + ctx.hangar.reach(o) - o.total;
  /** While the guide is on, what the own star system has comes before what another one has. */
  const away = (only) => (o) => (only && o.system !== only ? 1 : 0);
  const sooner = (only) => (a, b) => HOW.indexOf(a.kind) - HOW.indexOf(b.kind) || away(only)(a.offer) - away(only)(b.offer) || (a.kind === 'save' ? asks(a.offer) - asks(b.offer) : ctx.hangar.reach(a.offer) - ctx.hangar.reach(b.offer));
  const shipFacts = (e) => (e ? ctx.coach.ship(e.id) : null);
  const rides = (vehicle, own) => ridesOf(vehicle, shipFacts(own), (name) => shipFacts(ctx.m.catalog.find('ship', name))?.cargo);

  function shipForWork(work, { list, own, have, only }) {
    const mine = own && list.find((x) => x.ship.id === own.id);
    const able = !!mine && does(mine, work);
    const all = list.filter((x) => x.ship.id !== own?.id && does(x, work) && (!able || !BETTER[work] || BETTER[work](x, mine.ship)))
      .map(({ ship, opens, why, crew, rentFirst }) => { const w = way(ship, have); return w && { ...w, ship, opens, why, crew, rentFirst, rides: rides(ship.name, own) }; }).filter(Boolean).sort(sooner(only));
    const [first, ...other] = all;
    if (first) return { work, does: able, ...first, other };
    return { work, does: able, kind: able ? 'have' : null, offer: null, short: null, ship: able ? mine.ship : null, opens: mine?.opens ?? null, why: null, crew: null, rentFirst: false, rides: null, other: [] };
  }
  /**
   * The ship to take for a kind of work: the one with the lowest sum of price and way that the money can rent, else buy, else the cheapest to save up for. `does` says that the own ship does this work,
   * and then only a better one is named, or `have`. Without a work it is the cheapest way into one the own ship does not do, those they like first, and `tiles` has the answer for each work.
   */
  function shipFor(o) {
    return guide(o, (only) => shipIn(options(o), only), ({ kind, ship, offer }) => [kind, ship?.id, offer?.place]);
  }
  function shipIn({ work, money: asked }, only) {
    const me = ctx.coach.player();
    const have = amount(asked) ?? me.money;
    const facts = { list: named(only), own: shipBy(me.shipId), have, only };
    const wanted = SAME_WORK[work] ?? work;
    if ([...WORKS, ...BY_ROLE, 'on foot', 'jobs'].includes(wanted)) return shipForWork(wanted, facts);
    const likes = me.likes.map((k) => SAME_WORK[k] ?? k);
    const tiles = [...WORKS, ...BY_ROLE.filter((w) => likes.includes(w) && !WORKS.includes(w))].map((w) => ({ ...shipForWork(w, facts), liked: likes.includes(w) })).filter((t) => t.kind).sort((a, b) => b.liked - a.liked);
    const open = tiles.filter((t) => t.kind !== 'have');
    const rather = [open.filter((t) => t.liked), open.filter((t) => !t.does), open].find((l) => l.length) ?? [];
    const best = [...rather].sort(sooner(only))[0] ?? tiles[0] ?? shipForWork('mining', facts);
    const [cheapest] = best.kind === 'save' ? ctx.hangar.all().map((e) => ctx.hangar.row(e, have, only)).filter((s) => sold(s.rentPick)).sort((a, b) => away(only)(a.rentPick) - away(only)(b.rentPick) || a.rentPick.cost - b.rentPick.cost) : [];
    return { ...best, tiles: tiles.map(({ other, ...t }) => t), first: cheapest ? { ship: cheapest, offer: cheapest.rentPick, short: Math.max(0, cheapest.rentPick.cost - have) } : null };
  }

  /** What an average ship can do that lands on the same pad, over all that a dealer sells or rents out. */
  function shipMiddle() {
    const pads = Map.groupBy(ctx.hangar.all().map((e) => ({ e, row: ctx.hangar.row(e) })).filter(({ row: r }) => r.pad && (r.rentPick || r.buyPick)), ({ row: r }) => r.pad);
    const FACTS = { shield: 'shield', hull: 'health', scm: 'scm', claim: 'claim', range: 'quantumRange', cargo: 'cargo' };
    const of = ({ e, row: r }, key) => (key === 'cargo' ? r.cargo : key === 'claim' ? e.ship?.claim?.minutes : e.ship?.[key]);
    return Object.fromEntries([...pads].map(([pad, list]) => [pad, { ships: list.length, ...Object.fromEntries(Object.entries(FACTS).map(([name, key]) => [name, middle(list.map((x) => of(x, key)).filter((n) => n > 0))])) }]));
  }

  // --- Parts and other things of one kind, without a ship ---

  let heap = { of: null };
  /** All things of the catalog by their kind. */
  function byKind() {
    if (heap.of !== ctx.m.catalog) heap = { of: ctx.m.catalog, kinds: Map.groupBy(ctx.m.catalog.list.filter((e) => e.kind === 'item'), (e) => smallKind(e.name, whatIs(e))) };
    return heap.kinds;
  }
  const sold = (o) => !!o && ctx.shop.sells(o);
  /**
   * What the slots of the own ship hold and take. A missile goes into a rack made for its size. Of what has no slot in the lists, like a flight blade, nobody can say it, so `takes` and `has` answer null.
   * `misfit` says of what it does not take why: too large or too small for every slot of this kind, or none.
   * Null when there is no ship, or nobody has looked at its slots yet.
   */
  function ownSlots() {
    const id = ctx.coach.player().shipId;
    const slots = id && ctx.hangar.slotsOf(id);
    if (!slots) return null;
    const noted = ctx.hangar.fittedIn(id);
    const parts = slots.map((s) => thing(noted[s.id]) ?? stockOf(s, ctx.m.catalog)).filter(Boolean);
    const racks = new Set(parts.map((e) => e.stats.find((m) => m.key === 'msize')?.value).filter(Boolean));
    const kinds = new Set(slots.map((s) => plainType(s.type)));
    function misfit(e) {
      const sizes = e.type === 'Missile' ? [...racks].map((n) => [n, n]) : slots.filter((s) => s.type === e.component?.type).map((s) => [s.min, s.max]);
      return !sizes.length ? 'none' : e.size > Math.max(...sizes.map(([, most]) => most)) ? 'large' : e.size < Math.min(...sizes.map(([least]) => least)) ? 'small' : 'none';
    }
    return {
      misfit,
      holds: new Set(parts.map((e) => e.id)), has: (kind) => (kind === 'Missile' ? racks.size > 0 : SLOTTED.has(kind) ? kinds.has(kind) : null),
      takes: (e) => (e.type === 'Missile' ? racks.has(e.size) : LABELS[e.component?.type] ? slots.some((s) => ctx.hangar.fits(e, s)) : null),
    };
  }
  const partRow = (own) => ({ entry: e, metrics, offer }) => ({ ...row(e), group: smallKind(e.name, whatIs(e)), metrics, pick: offer, sold: sold(offer), fits: own && own.takes(e), yours: !!own?.holds.has(e.id), get: sold(offer) ? null : howToGet(e.id) });
  const priced = (only) => (e) => ({ entry: e, name: e.name, metrics: e.stats, offer: pick(e, { only }) });

  /**
   * All things of one kind, or of several, for somebody who looks without a ship. `best` order goes by the first number of the kind and then by the lower sum of price and way, and where nobody has measured them by the price.
   * Else `sort` is cheap, near, or the key of a number. `total`, `measured` and `sold` count all of this size, `best` is the strongest one a shop has, `fits` in a row says whether the own ship takes it.
   * `kinds` are those next to it to choose from, each with how many there are and whether the own ship has a slot for it. `slots` says that its slots are known: until then nobody can cut the list to what `fits`.
   */
  function partsList(o) {
    const { kind = 'Ship gun', size = null, sort = 'best', q = '', sold: inShops = false, fits = false, guided } = options(o);
    const asked = [kind].flat();
    const all = asked.flatMap((k) => byKind().get(k) ?? []);
    const own = ownSlots();
    const [, next] = HEAPS.find(([, list]) => list.some(([k]) => asked.includes(k))) ?? HEAPS[0];
    const list = all.filter((e) => size == null || size === '' || e.size === Number(size)).map(priced(ctx.hangar.nearby(guided)));
    const { cheap, near } = ctx.hangar.byOffer((x) => x.offer);
    const measured = list.filter((x) => x.metrics.length).length;
    const numberOf = (x) => { const m = x.metrics.find((y) => y.key === sort); return m ? (m.better === 'low' ? -m.value : m.value) : -Infinity; };
    const byKey = (a, b) => (numberOf(a) === numberOf(b) ? 0 : numberOf(b) - numberOf(a)) || ctx.hangar.strongest(a, b);
    const best = (a, b) => (a.metrics.length || b.metrics.length ? ctx.hangar.strongest(a, b) : cheap(a, b));
    const words = wordsIn(q);
    const rows = list.filter((x) => words.every((w) => x.entry.hay.includes(w)) && (inShops !== true || sold(x.offer)) && (fits !== true || !own || own.takes(x.entry)))
      .sort(sort === 'cheap' ? cheap : sort === 'near' ? near : list.some((x) => numberOf(x) > -Infinity) ? byKey : best).map(partRow(own));
    return {
      rows, sizes: [...new Set(all.map((e) => e.size).filter((n) => n != null))].sort((a, b) => a - b), total: list.length, measured, sold: list.filter((x) => sold(x.offer)).length,
      best: list.filter((x) => x.metrics.length && sold(x.offer)).sort(best)[0]?.entry.id ?? null, slots: !!own,
      kinds: next.map(([k, label]) => ({ kind: k, label, count: byKind().get(k)?.length ?? 0, fits: own && own.has(k) })).filter((k) => k.count),
    };
  }

  /** Up to three parts of one kind side by side, and for each number which of them have the best one. The first one says which kind it is. `guided` as in howToGet(). */
  function partsCompare(ids, o) {
    const all = [...new Set([ids].flat())].map(thing).filter((e) => e?.kind === 'item');
    const kindOf = (e) => smallKind(e.name, whatIs(e));
    const own = ownSlots();
    const picked = all.filter((e) => kindOf(e) === kindOf(all[0])).slice(0, SIDE);
    return guide(o, (only) => {
      const things = picked.map(priced(only)).map(partRow(own)).map((x) => ({ ...x, price: x.sold ? x.pick.price : null }));
      const of = (better) => [...new Set(things.flatMap((x) => x.metrics.filter((m) => m.better === better).map((m) => m.key)))];
      return { things, best: bestOf(things.map((x) => ({ price: x.price, ...Object.fromEntries(x.metrics.map((m) => [m.key, m.value])) })), { high: of('high'), low: [...of('low'), ...(things.length ? ['price'] : [])] }) };
    }, ({ things }) => things.map((x) => x.pick && [x.pick.place, x.pick.shop]));
  }

  /** What an average thing of its kind does, for the bars of one thing: guns over their kind, armor over its place on the body, parts of ships over kind and size. Null where fewer than five have numbers. */
  function middleOf(kind, size) {
    const worn = ctx.kit.lines(kind);
    const list = worn ?? (byKind().get(kind) ?? []).filter((e) => size == null || e.size === Number(size)).map((e) => e.stats);
    const keys = new Map(list.flat().map((m) => [m.key, m]));
    const numbers = [...keys].map(([key, { label, better, unit }]) => ({ key, label, value: middle(list.map((stats) => stats.find((m) => m.key === key)?.value)), better, unit })).filter((m) => m.value != null);
    return numbers.length ? { count: list.length, numbers } : null;
  }

  // --- How to get a thing ---

  let wikelo = { of: null };
  /** What Wikelo hands out, { id of the thing: trade }: every time, or by chance as one of several sets of prizes. */
  function handedOut() {
    if (wikelo.of !== ctx.m.trades) {
      const of = (list) => new Map(list.flatMap((t) => t.gives.map((g) => [g.entryId, t])));
      wikelo = { of: ctx.m.trades, always: of(ctx.m.trades.filter((t) => !t.sets)), chance: of(ctx.m.trades.filter((t) => t.sets)) };
    }
    return wikelo;
  }
  const lootOf = (e) => ctx.m.raw.gameLoot?.[e.uuid] ?? ctx.m.raw.gameLoot?.[e.cstoneId] ?? [];
  /** "Recco Battaglia, "Blackbox Retrieval"" names who gives the job and what it is called. Often only who gives it is known. */
  function jobIn(where) {
    const [, from, title = null] = /^(.*?)(?:, "(.+)")?$/.exec(where);
    return { from, title, uuid: title && (ctx.m.byTitle.get(title)?.uuid ?? null) };
  }
  /**
   * How to come by a thing, `how` in one word (howToGet in data/blueprints.js), and what belongs to it: the `offer` of a shop for one piece or the smallest box, also one that is sold out or old, the `trade` with Wikelo, the `job` that gives it,
   * the place where it turns up most often (`find`), its blueprint with the number of jobs that give that one, for what is dug up the key of the `ore`, for what a creature drops the `source` in words, and the ready-made `goal` that brings it. Null for what is not in the lists.
   * `guided` names the own star system where the guide keeps the player there and the other shops would have given another offer.
   */
  function howToGet(id, o) {
    const e = thing(id);
    if (!e) return null;
    const { always, chance } = handedOut();
    const loot = lootOf(e);
    const jobs = e.blueprintId ? ctx.craft.jobsOf(e.blueprintId) : 0;
    const words = droppedBy(e.name);
    const ore = e.kind === 'commodity' ? ctx.m.ores.find((x) => [x.entryId, x.rawId, x.refinedId].includes(e.id) && x.best?.area)?.key ?? null : null;
    const how = wayOf(e, { loot, trade: always.has(e.id), job: jobs > 0, prize: chance.has(e.id), mined: !!ore, dropped: !!words });
    const trade = how === 'trade' ? always.get(e.id) : how === 'chance' ? chance.get(e.id) : null;
    const reward = how === 'job' ? loot.find((l) => l.how === REWARD) : null;
    const { offer, guided } = guide(o, (only) => ({ offer: e.buy.length ? pick(e, { amount: 1, only }) : null }), ({ offer: x }) => x && [x.place, x.shop]);
    return {
      id: e.id, how, offer, guided, trade: trade ? { uuid: trade.uuid, title: trade.title, gives: trade.gives.length, sets: trade.sets?.length ?? null } : null,
      job: reward ? jobIn(reward.where) : null, find: how === 'find' ? loot[0] ?? null : null, blueprint: e.blueprintId ? { uuid: e.blueprintId, jobs } : null, ore, source: words ? { words, go: null } : null, goal: goalGiving(e.name),
    };
  }

  // --- Make it or buy it ---

  const MACHINE = 'RediMake Item Fabricator'; // the one for the own hangar
  const HOUR = 3600000;
  let bench = { of: null };
  /**
   * What making each thing costs beside buying it (makeOrBuy() in data/blueprints.js), with the shops of the star system `only`, or of all. Each blueprint is worked out when it is asked for,
   * and that counts until the prices, the hour, the place, the ship, the money or the notebook change.
   */
  function workshop(only = null) {
    const { shipId } = ctx.coach.player();
    const { owned, stash, fabricator, fitted, rented } = ctx.book.get();
    const slots = shipId ? ctx.hangar.slotsOf(shipId) : null;
    const key = JSON.stringify([Math.floor(ctx.now() / HOUR), ctx.shop.from(), ctx.shop.home(), shipId, money(), owned, stash, fabricator, fitted[thing(shipId)?.moduleOf ?? shipId], rented]);
    if (bench.of !== ctx.m || bench.slots !== slots || bench.key !== key) bench = { of: ctx.m, slots, key, by: new Map() };
    return bench.by.get(only) ?? bench.by.set(only, setUp(only, { slots, shipId: rented.includes(shipId) ? null : shipId, mine: new Set(owned), stash: stash.filter((s) => s.entryId), fabricator })).get(only);
  }
  /**
   * `fits` says whether the own ship takes the thing, null where nobody can say it, and `misfit` why not. `fitted` is the part of the own ship that it would replace: of several groups of slots the one where it brings the most.
   * `more` are the slots in which it would do more than what is there. No ship, no advice about parts, and none for a rented one.
   */
  function setUp(only, { slots, shipId, mine, stash, fabricator }) {
    const { catalog, update } = ctx.m;
    const picks = new Map(); // every offer belongs to one thing, so the first one stands for the list
    const buy = (offers, { scu, count } = {}) => {
      if (!offers.length) return null;
      const known = picks.get(offers[0]) ?? picks.set(offers[0], new Map()).get(offers[0]);
      const how = `${scu}|${count}`;
      if (!known.has(how)) known.set(how, pick(offers, { scu, count, only }));
      return known.get(how);
    };
    const names = new Map();
    const entryOf = (name) => { if (!names.has(name)) { const two = ['commodity', 'item'].map((kind) => catalog.find(kind, name)).filter(Boolean); names.set(name, two.find((e) => e.buy.length) ?? two[0] ?? null); } return names.get(name); };
    const peers = Map.groupBy(catalog.list.filter((e) => e.kind === 'item' && e.stats.length), (e) => `${e.type}|${e.size}`);
    const machineAt = pick(catalog.find('item', MACHINE), { only });
    const machine = fabricator ? 0 : sold(machineAt) ? machineAt.cost : null;
    const own = ownSlots();
    const groups = shipId && slots ? ctx.hangar.groupsOf(shipId, slots) : [];
    const plan = planOf(groups, { pick: (x, o) => pick(x, { ...o, only }), money: money(), takes: ctx.hangar.takes });
    const beats = plan.groups.flatMap(({ best }, i) => (best ? [{ best, part: thing(best.id), over: new Set(groups[i].ups.map((u) => u.entry.id)) }] : []));
    const given = ctx.craft.sources();
    const done = new Map();
    function replaced(e) {
      const all = groups.filter((g) => g.part?.id === e.id || g.ups.some((u) => u.entry.id === e.id));
      const good = ({ part }) => part && (part.id === e.id || asGood(part, e));
      const planned = (g) => plan.groups[groups.indexOf(g)].best;
      const [main] = e.stats;
      const does = ({ part }) => { const n = part.stats.find((m) => m.key === main?.key)?.value ?? -Infinity; return main?.better === 'low' ? -n : n; };
      const [weakest = null] = all.filter((g) => g.part).sort((a, b) => does(a) - does(b));
      // The part itself, or the one a shop has in its place, is aboard already, and My ship names neither for the other slots that take it
      const aboard = (instead) => { const both = [e.id, instead?.id]; return all.every((g) => good(g) || !both.includes(planned(g)?.id)) ? all.find(({ part }) => part && both.includes(part.id))?.part ?? null : null; };
      return { fitted: weakest?.part ?? null, enough: (instead) => all.length > 0 && (all.every(good) || !!aboard(instead)), aboard };
    }
    function work(b) {
      const e = thing(b.entryId);
      const opts = (update?.details.blueprints[b.uuid]?.parts ?? []).filter((p) => p.options.length > 1).map((p) => ({ part: p.name, names: p.options.map((o) => o.name) }));
      const better = e && beats.find((x) => x.best.id !== e.id && x.over.has(e.id) && asGood(x.part, e))?.best;
      const { fitted: weakest, enough, aboard } = e?.component ? replaced(e) : { fitted: null, enough: false };
      const got = weigh(b, { thing: e, others: e?.stats.length ? peers.get(`${e.type}|${e.size}`) ?? [] : [], owned: b.isDefault || mine.has(b.uuid), given: given ? given.has(b.uuid) : b.missionCount > 0, opts, machine, better: better ?? null, fitted: enough, home: only, entryOf, pick: buy, stash });
      const fits = e && own && own.takes(e);
      const fitted = (got.answer === 'fitted' && aboard(got.instead)) || weakest;
      return { ...got, fitted, fits, misfit: fits === false ? own.misfit(e) : null, inShip: !!e && !!own?.holds.has(e.id) };
    }
    return {
      machineAt, ores: new Map(), of: (b) => done.get(b.uuid) ?? done.set(b.uuid, work(b)).get(b.uuid),
      more: (e) => groups.filter((g) => g.ups.some((u) => u.entry.id === e.id && !u.isStock && (g.empty || u.metrics[0]?.verdict === 'better'))),
    };
  }
  ctx.workshop = workshop;

  const lastsFor = ({ load, scu }) => (load && scu ? Math.floor(load / scu + 1e-9) : null);
  const awayness = (f) => (f ? f.jumps * 1e4 + (f.seconds ?? R.LOST.minutes * 60) / 60 : Infinity);
  /** A material that no shop has: where to mine it, or else how to come by it. */
  function unsold(m, only) {
    const { ores } = workshop(only); // hundreds of things want the same few
    if (!ores.has(m.name)) {
      const key = ctx.m.ores.find((x) => norm(x.refinedName) === norm(m.name) || x.key === norm(m.name))?.key;
      const got = key ? ctx.api.ore(key, only ? { system: only } : undefined) : null;
      ores.set(m.name, got && { key, methods: got.methods, go: got.go ?? null });
    }
    const ore = structuredClone(ores.get(m.name));
    return { ...m, ore, get: ore || thing(m.entryId)?.kind !== 'item' ? null : howToGet(m.entryId, { guided: !!only }) };
  }
  /** The own ship as { id, name } while nobody has looked up its slots. For a rented one there is no advice about parts, so nothing to look up either. */
  const ownShip = () => { const { shipId: id, shipName: name } = ctx.coach.player(); return id ? { id, name } : null; };
  const unasked = () => { const { shipId } = ctx.coach.player(); return ctx.book.get().rented.includes(shipId) ? null : ctx.hangar.unasked(shipId); };
  /** Everything about making one thing. */
  function made(b, only) {
    const shop = workshop(only);
    const { own, buy, missing, ...x } = shop.of(b);
    const owned = b.isDefault || ctx.book.get().owned.includes(b.uuid);
    const kept = ctx.api.stash();
    const [e, other] = [thing(b.entryId), thing(x.better?.id ?? x.instead?.id)];
    const materials = {
      buy: buy.map((i) => ({ ...i, box: i.load ? Math.min(...(i.offer.boxes?.length ? i.offer.boxes : [1])) : null, lasts: lastsFor(i) })), missing: missing.map((m) => unsold(m, only)),
      own: own.map((m) => ({ ...m, at: kept.filter((s) => s.entryId === m.entryId).map(({ place, amount }) => ({ place, amount })) })),
    };
    const { fabricator: have } = ctx.book.get();
    const fabricator = { have, id: ctx.m.catalog.find('item', MACHINE)?.id ?? null, name: MACHINE, offer: shop.machineAt };
    function first() {
      if (!owned) return { what: 'blueprint', job: ctx.craft.jobFor(b.uuid), jobs: ctx.craft.jobsOf(b.uuid) };
      const [near] = [...materials.buy.map((i) => ({ i, way: awayness(i.offer.flight) })), ...materials.missing.map((i) => ({ i, way: awayness(i.ore?.go?.flight) }))].sort((p, q) => (p.way === q.way ? 0 : p.way - q.way));
      if (near) return { what: 'material', offer: null, ore: null, get: null, ...near.i };
      return have ? null : { what: 'fabricator', ...fabricator };
    }
    const lasting = materials.buy.map((i) => i.lasts).filter((n) => n != null);
    return {
      uuid: b.uuid, name: b.name, entryId: b.entryId ?? null, what: ctx.craft.whatOf(b), size: e?.size ?? null, time: b.time, seconds: b.seconds, owned, ...x, ...materials, ship: ownShip(), fitted: x.fitted && { id: x.fitted.id, name: x.fitted.name, numbers: beside(x.fitted.stats, e.stats) }, lasts: lasting.length ? Math.min(...lasting) : null, after: x.saves != null && x.machine != null ? x.saves - x.machine : null,
      than: e && other ? { id: other.id, name: other.name, numbers: beside(e.stats, other.stats) } : null, first: first(), fabricator, get: ['get', 'only'].includes(x.answer) ? howToGet(b.entryId, { guided: !!only }) : null, unasked: e?.component ? unasked() : null,
    };
  }
  /**
   * Make it or buy it: the answer in one word, and what stands behind it. `answer`, `make`, `missing`, `buy`, `own`, `old`, `shop`, `instead`, `better`, `machine`, `saves` and `upTo` are those of data/blueprints.js.
   * `ship` is the one that `better`, `fits`, `misfit` and `fitted`, the part in it that this one would replace, go by.
   * `lasts` is for how many of them the boxes are enough, `after` what is saved once the fabricator is paid, `than` the part it is held against with the numbers of both, and `first` what is missing first:
   * the blueprint with the `job` that gives it, the material that lies nearest, or the fabricator. `unasked` is the own ship as long as nobody has looked up its slots, so that My ship cannot say yet whether it has something better for one. Null for a blueprint that is not in the lists.
   */
  function makeOrBuy(uuid, o) {
    const b = typeof uuid === 'string' ? ctx.m.catalog.blueprints.get(uuid) : null;
    return b ? guide(o, (only) => made(b, only), ({ answer, make, shop }) => [answer, make, shop?.system, shop?.place, shop?.cost]) : null;
  }
  /** "I have one", for good. */
  function setFabricator(on) {
    ctx.book.setFabricator(!!on);
    return changed(!!on);
  }
  /**
   * What is worth making today: a thing whose blueprint the player has or can get, that is of use to them and not beaten by My ship, and that costs clearly less than the shop asks, with the fabricator. Of several the one that brings the most for a run of its job.
   * When nothing `pays`, `best` still is the best there is to make, and for somebody without a ship the one of the things everybody can make from the `start` that shows best why. `inShip` sets the thing against the part it would replace. `doors` count what the list shows.
   * It asks the wiki nothing: `unasked` is the own ship as long as nobody has looked up its slots, and until then the answer is that of somebody without a ship.
   */
  function worthMaking(o) {
    const { shipId } = ctx.coach.player();
    const known = !!shipId && !!ctx.hangar.slotsOf(shipId);
    const { guided } = options(o);
    const { rows, all, views, materials } = ctx.api.blueprints({ limit: Infinity, guided });
    const given = ctx.craft.sources();
    const kept = new Set(ctx.api.stash().map((s) => s.entryId).filter(Boolean));
    const [mine] = materials.filter((m) => m.count && ['commodity', 'item'].some((kind) => kept.has(ctx.m.catalog.find(kind, m.name)?.id))).sort((a, b) => b.count - a.count);
    const answer = guide(o, (only) => {
      const shop = workshop(only);
      const list = rows.map((r) => ({ r, b: ctx.m.catalog.blueprints.get(r.uuid), odds: r.owned ? 1 : given?.get(r.uuid)?.odds ?? 0 })).map((x) => ({ ...x, x: shop.of(x.b), e: thing(x.b.entryId) }));
      const useful = ({ x, e }) => !x.inShip && x.answer !== 'fitted' && (e?.component ? shop.more(e).length > 0 : true);
      const good = list.filter((c) => c.odds > 0 && c.x.saves >= R.LITTLE && useful(c)).sort((p, q) => q.x.saves * q.odds - p.x.saves * p.odds);
      const pays = good.find(({ x }) => !x.better && ['now', 'make'].includes(x.answer) && x.saves - x.machine >= R.LITTLE);
      const start = known || good.length ? null : list.filter(({ r, x }) => r.isDefault && x.saves != null && x.itself).sort((p, q) => p.x.saves - q.x.saves)[0];
      const best = pays ?? good[0] ?? start;
      if (!best) return { pays: false, best: null };
      const [there] = best.e?.component ? shop.more(best.e) : [];
      const { type, can, of } = best.r;
      return { pays: !!pays, best: { ...made(best.b, only), type, can, of, start: best === start, fits: best.x.fits, inShip: there?.part ? { id: there.part.id, name: there.part.name, numbers: beside(there.part.stats, best.e.stats) } : null } };
    }, ({ pays, best }) => [pays, best?.uuid, best?.make, best?.shop?.system, best?.shop?.place]);
    return {
      ...answer, ship: ownShip(), unasked: unasked(), doors: { worth: views.worth.count, open: views.open.count, owned: views.owned.count, new: views.new.count, all, nosale: views.nosale.count, nosaleOpen: views.nosale.open, material: mine ? { key: mine.key, name: mine.name, count: mine.count } : null },
    };
  }

  // --- What to take along ---

  /** The packing list for a job, by what it is about. A job that is in no list goes by its title, and the game files know which fights are on foot. */
  const BY_TITLE = [['kit-rescue', /\b(rescue|medical)\b/i], ['kit-salvage', /salvage/i], ['kit-hand-mining', /hand mined/i], ['kit-vehicle-mining', /vehicle mined/i], ['kit-ship-mining', /\b(mining|mined|ore)\b/i], ['kit-bunkers', /bunker/i], ['kit-bounties', /bounty/i], ['kit-hauling', /haul|cargo|deliver/i]];
  const BY_KIND = { Hauling: 'kit-hauling', Delivery: 'kit-hauling', Salvage: 'kit-salvage', Refueling: null }; // who shoots there does not matter
  const BY_FIGHT = { ships: 'kit-bounties', foot: 'kit-bunkers', both: 'kit-bunkers' };
  function kitForJob({ id, title }) {
    const m = ctx.m.missions.get(id);
    const kind = m ? kindOf(m) : null;
    if (!m || kind === 'Mining') return BY_TITLE.find(([, words]) => words.test(`${kind ?? ''} ${m ? titleFor(m) : title ?? ''}`))?.[0] ?? null;
    return Object.hasOwn(BY_KIND, kind) ? BY_KIND[kind] : BY_FIGHT[marksOf(m).fight] ?? (kind === 'Bounty Hunter' ? 'kit-bounties' : null);
  }
  /** Which list: the one asked for, that of a goal, or without a word the one for the running job, else for the first thing they like, else for the first hours. */
  function listFor(id) {
    const lists = ctx.api.coachKits();
    const by = (key) => lists.find((k) => k.id === key) ?? null;
    if (id != null) {
      const goal = by(id) || typeof id !== 'string' ? null : ctx.api.goals().builtIn.find((g) => g.id === id);
      const list = by(goal?.pack ?? id) ?? (goal?.kit.length ? { id, name: goal.title, items: goal.kit.map((i) => ({ count: 1, must: true, ...i })) } : null);
      return { list, because: null, job: null };
    }
    const job = ctx.api.game().now?.job;
    const forJob = job && by(kitForJob(job));
    if (forJob) return { list: forJob, because: 'job', job: { id: job.id ?? null, title: job.title ?? null } };
    const liked = ctx.coach.player().likes.map((k) => lists.find((l) => l.kinds.includes(k))).find(Boolean);
    return { list: liked ?? by('kit-first-hours'), because: liked ? 'likes' : 'start', job: null };
  }
  const notes = () => ctx.book.get().have ?? [];
  /** Has the player one, in any color? What everybody starts with counts until somebody takes the tick away: that one stands in the notebook as its id with a minus. */
  const owns = (ids, plain) => { const have = notes(); return ids.some((id) => have.includes(id)) || (FROM_THE_START.includes(plain) && !ids.some((id) => have.includes(`-${id}`))); };
  /** Where the notebook has some of it. That is only told: what the player has at hand says the tick. */
  const lying = (ids, kept) => kept.filter((s) => ids.includes(s.entryId)).map(({ place, amount }) => ({ place, amount }));

  /** One thing of a list with every look of it a shop could have. */
  function goodsOf(item, buy, kept) {
    const e = thing(item.entryId);
    const { name: plain, all } = e ? ctx.kit.looks(e) : { name: item.name, all: [] };
    const ids = all.map((x) => x.id);
    return {
      key: item.of?.entryId ?? item.entryId ?? item.name, id: e?.id ?? null, name: item.name, plain, count: item.count, must: !!item.must, why: item.why ? reasonOf(item.why) : null, about: item.why ?? null,
      ticked: owns(ids, plain), start: FROM_THE_START.includes(plain), of: item.of ?? null, stash: lying(ids, kept),
      instead: (item.instead ?? []).map((i) => ({ i, e: thing(i.entryId) })).filter((x) => x.e).map(({ i, e: other }) => ({ id: other.id, name: i.name, offer: buy(other, { count: item.count }) })),
      offers: all.flatMap((x) => x.buy.map((o) => ({ ...o, id: x.id, name: x.name, own: x.id === e.id }))),
    };
  }
  /**
   * What to take along and the one place to get it (packing() in data/kit.js). `id` is a list of the coach or a goal; without it the running job decides, and `because` says what did.
   * `things` are the rows of the list in its order, each with what `is` with it: here (in the sum, with price, shop and color), ticked, rest (sold elsewhere or nowhere) or apart (not counted). `cars` are never in the sum.
   */
  function packing(id = null, o) {
    const { list, because, job } = listFor(id);
    if (!list) return null;
    const swaps = ctx.book.get().swaps ?? {};
    const isCar = (i) => thing(i.entryId)?.kind === 'ship';
    const [own, kept] = [shipBy(ctx.coach.player().shipId), ctx.api.stash()];
    return guide(o, (only) => {
      const buy = (x, how) => pick(x, { ...how, only });
      const goods = swapped(list.items.filter((i) => !isCar(i)).map((i) => ({ instead: [], ...i })), swaps).map((i) => goodsOf(i, buy, kept));
      const { top, rest, apart, ...plan } = packed(goods, buy, { home: homeOf(only) });
      const of = (key) => goods.find((g) => g.key === key);
      const got = (top?.got ?? []).map(({ key, ...g }) => { const t = of(key); return { entryId: key, id: g.id, name: g.name, color: g.id === t.id ? null : colorOf(g.name, t.plain), price: g.price, count: g.count, shop: g.shop, updatedAt: g.updatedAt }; });
      const elsewhere = (list1) => list1.map(({ key, ...r }) => ({ entryId: key, ...r, get: r.offer && ctx.shop.sells(r.offer) ? null : howToGet(of(key).id, { guided: !!only }) }));
      const [missing, dear] = [elsewhere(rest), elsewhere(apart)];
      const cars = list.items.filter(isCar).map((i) => { const e = thing(i.entryId); return { id: e.id, name: i.name, must: !!i.must, why: i.why ? reasonOf(i.why) : null, rent: buy(e, { rent: true }), buy: buy(e), rides: rides(i.name, own), instead: (i.instead ?? []).map((x) => ({ id: x.entryId, name: x.name })) }; });
      return {
        id: list.id, name: list.name, for: list.for ?? null, kinds: list.kinds ?? [], because, job, ...plan, top: top && { ...top, got }, rest: missing, apart: dear, cars,
        instead: Object.fromEntries(goods.filter((t) => t.instead.length).map((t) => [t.key, t.instead])),
        things: goods.map(({ key, offers, ...t }) => {
          const here = got.find((g) => g.entryId === key);
          const other = [...missing, ...dear].find((r) => r.entryId === key);
          return { entryId: key, ...t, id: here?.id ?? t.id, is: here ? 'here' : t.ticked ? 'ticked' : dear.includes(other) ? 'apart' : 'rest', color: here?.color ?? null, price: here?.price ?? null, shop: here?.shop ?? null, updatedAt: here?.updatedAt ?? null, offer: other?.offer ?? null, get: other?.get ?? null };
        }),
        tip: TIPS[list.id]?.replace('{ship}', cars.some((c) => c.rides?.own) ? `your ${own.name}` : 'a Nomad') ?? null, note: list.note ?? null, sure: list.sure ?? null, sources: list.sources ?? [],
      };
    }, ({ top }) => top && [top.system, top.place, top.cost]);
  }
  const CLASSES = ['light', 'medium', 'heavy', 'super', 'flight', 'cold', 'hot'];
  /** The armor the player has, for suitOf(): what was ticked goes before what everybody finds in their room. `have` is 'start' for that, else { place }, null where the notebook has none. */
  const wardrobe = (kept) => [...notes(), ...FROM_THE_START.map((name) => ctx.m.catalog.find('item', name)?.id)].map(thing).filter(Boolean).flatMap((e) => {
    const { name, all, line } = ctx.kit.looks(e);
    const ids = all.map((x) => x.id);
    const [lies = null] = lying(ids, kept);
    return line && owns(ids, name) ? [{ line, ids, id: e.id, name: e.name, have: lies || notes().some((id) => ids.includes(id)) ? { place: lies?.place ?? null } : 'start' }] : [];
  });
  /**
   * A whole suit from one counter (suitOf() in data/kit.js) and a backpack it can carry. Without a class the one to start with: medium, else light, whichever the money pays,
   * and where it pays neither the helmet and the undersuit of a light one (`whole` false); `lacks` is the money that is missing for that. `parts` changes single pieces, { helmet: id }. Null when no counter has a whole one.
   * What the player has `have` says for each piece, and `cost`, `shops` and `oldest` are for the others. With all of them there is no counter: `shop` and `place` are null.
   */
  function suit(weight = null, o) {
    const { parts = {} } = options(o);
    const have = money();
    if (weight != null && !CLASSES.includes(weight)) return null;
    const all = ctx.kit.pieces('suits');
    const kept = ctx.api.stash();
    const mine = wardrobe(kept);
    return guide(o, (only) => {
      const buy = (x, how) => pick(x, { ...how, only });
      const of = (w, slots) => suitOf(all, w, buy, { home: homeOf(only), parts: options(parts), mine, ...(slots && { slots }) });
      const pays = (s) => have == null || s.cost <= have;
      const [first, ...lighter] = weight != null ? [of(weight)] : ['medium', 'light'].map((w) => of(w)).filter(Boolean);
      const paid = weight != null || !first ? first : [first, ...lighter].find(pays);
      const s = paid ?? (first && of('light', ['helmet', 'undersuit']));
      if (!s) return null;
      const own = mine.find((m) => m.line.kind === 'backpack' && m.line.weight === s.weight);
      const bags = all.filter(({ line }) => (own ? line === own.line : line.kind === 'backpack' && line.weight === s.weight));
      const bag = bags.length ? buy(bags.flatMap((p) => p.offers)) : null;
      const pack = own ?? (bag && ctx.shop.sells(bag) ? { id: bag.id, name: bag.name, line: bags.find((p) => p.offers.some((x) => x.id === bag.id)).line, have: null } : null);
      return {
        ...s, whole: s === paid, lacks: pays(s) ? null : s.cost - have, parts: s.parts.map((p) => ({ ...p, stash: lying(ctx.kit.looks(thing(p.id)).all.map((x) => x.id), kept) })),
        pack: pack && { id: pack.id, name: pack.name, liters: litersOf(pack.line.store ?? 0), offer: bag, have: pack.have },
      };
    }, (s) => s && [s.system, s.place, s.cost]);
  }

  const CHEAP = 20; // aUEC for something to eat. Many meals fill no more for ten times that
  /** What to eat and drink here, or at the nearest place that has something: the most of both together, the most water and the most food. */
  function meals(only) {
    const all = ctx.kit.pieces('meds').filter(({ line }) => line.food || line.water).flatMap(({ line, offers }) => offers.filter((x) => ctx.shop.sells(x) && x.price < CHEAP).map((x) => ({ line, offer: pick([x], { only }) })));
    const way = ({ offer: x }) => (x.minutes ?? Infinity) + (x.jumps ?? 0) * 1e4;
    const [nearest] = ctx.shop.from() ? [...all].sort((a, b) => way(a) - way(b) || a.offer.price - b.offer.price) : [];
    const home = homeOf(only);
    const there = nearest ? all.filter((x) => x.offer.place === nearest.offer.place && x.offer.system === nearest.offer.system) : all.filter((x) => x.offer.system === home);
    const MOST = { both: ({ food = 0, water = 0 }) => (food && water ? food + water : 0), water: ({ water = 0 }) => water, food: ({ food = 0 }) => food };
    return Object.entries(MOST).flatMap(([most, n]) => {
      const [best] = (there.length ? there : all).filter((x) => n(x.line) > 0).sort((a, b) => n(b.line) - n(a.line) || a.offer.total - b.offer.total);
      return best ? [{ most, id: best.offer.id, name: best.offer.name, food: best.line.food ?? null, water: best.line.water ?? null, offer: best.offer }] : [];
    });
  }
  /**
   * What helps against what: for each trouble the plain medicine, its shop, or the way to it where no shop has one. `one` is the one shop that has all of those that are sold, and as long as nobody knows where the player is its prices are the answer.
   * `limit` is how much of it in the blood is too much, `all` how many medicines there are, and `meals` what fills the most here for little money.
   */
  function cures(o) {
    return guide(o, curesIn, ({ rows, one, meals: food }) => [...rows, one, ...food].map((x) => x && (x.offer ?? x).place));
  }
  function curesIn(only) {
    const all = ctx.kit.pieces('meds').filter(({ line }) => line.kind === 'medicine');
    const found = TROUBLES.map(([cure, trouble]) => ({ cure, trouble, ...all.find(({ line }) => line.cure === cure) })).filter((x) => x.line);
    const has = found.filter((x) => x.offers.some(ctx.shop.sells));
    const one = oneShop(has.map((x) => ({ key: x.cure, offers: x.offers })), (x, how) => pick(x, { ...how, only }), { home: homeOf(only) });
    const rows = found.map(({ cure, trouble, line, offers }) => {
      const inOne = one && !ctx.shop.from() ? offers.filter((x) => x.shop === one.shop && x.place === one.place && x.system === one.system) : [];
      const offer = pick(inOne.length ? inOne : offers, { only });
      const e = ctx.kit.entryOf(line);
      const isSold = sold(offer);
      return { cure, trouble, id: offer?.id ?? e?.id ?? null, name: line.name, does: CURES[cure], drug: line.drug ?? null, sold: isSold, offer, get: isSold ? null : howToGet(e?.id) };
    });
    return { rows, one: one && { ...one, n: one.got.length }, limit: DRUG_LIMIT, all: all.length, meals: meals(only) };
  }

  /**
   * Which tool for which task: the tool, its head and one filling, all from one place if there is one (`top`), and what they cost without those that are ticked. What no shop has stands in `missing`, and then there is no sum.
   * `first` is the task that goes with the running job, else with what they like. `multi` is the tool with the many heads, `lists` the small things that are in no other list.
   */
  function tools(o) {
    return guide(o, toolsIn, ({ rows }) => rows.map((r) => [r.top?.place, r.pieces.map((p) => p.offer?.place)]));
  }
  function toolsIn(only) {
    const buy = (x, how) => pick(x, { ...how, only });
    const kept = ctx.api.stash();
    const goods = new Map(TOOLS.flatMap((t) => [t.tool, t.head, t.refill]).filter(Boolean).map((name) => [name, goodsOf({ entryId: ctx.m.catalog.find('item', name)?.id, name, count: 1, must: true }, buy, kept)]));
    const rows = TOOLS.map(({ task, tool, head, refill, help, kinds }) => {
      const parts = [['tool', tool], ['head', head], ['refill', refill]].filter(([, name]) => name).map(([role, name]) => ({ role, ...goods.get(name) }));
      const wanted = parts.filter((p) => !p.ticked);
      const missing = wanted.filter((p) => !p.offers.some(sold));
      const has = wanted.filter((p) => !missing.includes(p));
      const top = onePlace(has, buy, { home: homeOf(only) });
      const pieces = parts.map((p) => {
        const offer = !has.includes(p) || top ? null : buy(p.offers); // no place has them all
        const o = offer ?? (has.includes(p) ? top.got.find((g) => g.key === p.key) : null);
        return { role: p.role, id: o?.id ?? p.id, name: p.name, ticked: p.ticked, price: o?.price ?? null, shop: o?.shop ?? null, updatedAt: o?.updatedAt ?? null, offer, get: missing.includes(p) ? howToGet(p.id) : null };
      });
      return { task, tool, head, refill, help, kinds, owned: !wanted.length, sold: !missing.length, missing: missing.map((p) => p.name), cost: missing.length ? null : pieces.reduce((n, p) => n + (p.price ?? 0), 0), top: top && without(top, 'got'), pieces };
    });
    const { list, because } = listFor(null);
    const wanted = [...(because === 'job' ? list.kinds : []), ...ctx.coach.player().likes];
    const { key, offers, id, name, ticked } = goods.get(TOOLS[0].tool);
    return {
      rows, first: (wanted.map((k) => TOOLS.find((t) => t.kinds.includes(k))).find(Boolean) ?? TOOLS[0]).task, multi: { id, name, ticked, offer: buy(offers) },
      lists: HEAPS.slice(1).map(([label, kinds]) => ({ label, kinds: kinds.map(([k]) => k), count: kinds.reduce((n, [k]) => n + (byKind().get(k)?.length ?? 0), 0) })),
    };
  }

  /** "I have it", for all lists and every color of the thing. */
  function setHave(entryId, on) {
    const e = thing(entryId);
    if (!e) return null;
    const { name, all } = ctx.kit.looks(e);
    const first = FROM_THE_START.includes(name);
    ctx.book.once(() => {
      for (const id of all.flatMap((x) => [x.id, `-${x.id}`])) if (notes().includes(id)) ctx.book.setHave(id, false);
      if (!on === first) ctx.book.setHave(first ? `-${e.id}` : e.id, true); // what everybody has needs a note only when it is gone
    });
    return changed(!!on);
  }
  /** Takes another thing that does the same in the place of one of a list, or with null the first one again. Answers all that was chosen so far. */
  function setSwap(entryId, otherId) {
    const item = typeof entryId === 'string' && ctx.api.coachKits().flatMap((k) => k.items).find((i) => i.entryId === entryId);
    if (!item || (otherId != null && otherId !== entryId && !item.instead.some((x) => x.entryId === otherId))) return null;
    ctx.book.setSwap(entryId, otherId ?? null);
    return changed({ ...ctx.book.get().swaps });
  }

  // --- What the player says about his ships ---

  /** Notes a part for some slots of a ship. Null, or the part the ship came with, takes the note away. Answers all notes of this ship, or null when nothing was noted. */
  function setFitted(shipId, slotIds, partId) {
    const e = shipBy(shipId);
    const has = e ? ctx.hangar.slotsOf(e.id) : null; // whoever names a slot has seen them, so nobody has to be asked
    const slots = [slotIds].flat().map((id) => has?.find((s) => s.id === id));
    const part = thing(partId);
    if (!slots.length || !slots.every(Boolean) || (partId != null && !slots.every((s) => ctx.hangar.fits(part, s)))) return null;
    ctx.book.once(() => { for (const s of slots) ctx.book.setFitted(e.moduleOf ?? e.id, [s.id], part && part.id !== s.stockUuid && part.name !== s.stockName ? part.id : null); });
    return changed({ ...ctx.hangar.fittedIn(e.id) });
  }
  function setRented(shipId, on) {
    const e = shipBy(shipId);
    if (!e) return null;
    ctx.book.setRented(e.id, !!on);
    return changed(!!on);
  }

  return { api: { shipPlan, shipFor, shipMiddle, setFitted, setRented, partsList, partsCompare, middleOf, howToGet, makeOrBuy, setFabricator, worthMaking, packing, setHave, setSwap, suit, cures, tools }, hover: {} };
};
