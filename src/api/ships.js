'use strict';
const path = require('node:path');
const { wordsIn } = require('../data/search');
const { createStore } = require('../data/store');
const { miningGear } = require('../data/mining');
const { getSlots, isShipPage, getUpgrades, stockOf, fits, groupSlots, gainOf, against, planOf, editionOf, byNumbers } = require('../data/ships');
const { row, options, DAY, SIDE, bestOf } = require('./shape');

const LAYOUT = 4; // raise when getSlots or extras changes what it returns. An old page has to go on working, for it is shown until the wiki has answered
const KEPT = 90 * DAY;
/** What a pilot asks about a ship besides its parts. The damage is for the guns it comes with. */
const extras = (d) => ({
  guns: d.weaponry?.pilot_sustained_dps || null, turrets: d.weaponry?.turret_sustained_dps || null, turn: d.agility?.pitch || null, bed: d.seating?.beds > 0 || null, seats: d.seating?.jump_seats || null,
  rifles: d.weapon_storage?.slots_rifle || null, storage: d.vehicle_inventory > 0 ? d.vehicle_inventory / 1e6 : null, dollars: d.msrp || null,
});
/** Which way a number is better. Size, crew and landing pad are in neither list: that depends on what somebody wants it for. */
const HIGH = ['cargo', 'shield', 'armor', 'health', 'scm', 'max', 'quantumSpeed', 'quantumRange', 'ore', 'guns', 'turrets', 'missiles', 'turn', 'seats', 'storage'];
const LOW = ['price', 'rentPrice', 'claim'];
/** The words are those of the jobs, so that one kind of work has one name everywhere. */
const ROLES = [
  ['mining', 'Mining', 'is_mining'], ['salvage', 'Salvage', 'is_salvage'], ['medical', 'Rescue', 'is_medical'], ['cargo', 'Hauling', 'is_cargo'], ['military', 'Fighting', 'is_military'],
  ['racing', 'Racing', 'is_racing'], ['ground', 'Ground vehicles', 'is_ground_vehicle'], ['exploration', 'Exploration', 'is_exploration'], ['starter', 'Starter', 'is_starter'], ['refuel', 'Refueling', 'is_refuel'],
];
const BEYOND = 1e9; // more than anything costs
const HARDLY = 0.1; // a price below this part of the money hardly matters, so there is no point in renting

module.exports = (ctx) => {
  let facts = null; // what UEX knows about each ship, by entry id
  let from = null;
  const uexOf = (e) => {
    if (from !== ctx.m.catalog) {
      from = ctx.m.catalog;
      facts = new Map();
      for (const v of ctx.m.raw.uexVehicles ?? []) { const hit = from.byId.get(v.uuid) ?? from.find('ship', v.name); if (hit && !facts.has(hit.id)) facts.set(hit.id, v); }
    }
    return facts.get(e.id) ?? facts.get(e.moduleOf) ?? null;
  };
  const all = () => ctx.m.catalog.list.filter((e) => e.kind === 'ship' && (e.ship || uexOf(e)));
  const get = (id) => { const e = ctx.m.catalog.byId.get(id); return e?.kind === 'ship' ? e : null; };
  const money = () => ctx.coach.player().money;
  const missing = (o, have) => (o && have != null && o.cost > have ? o.cost - have : null);
  /** Fresh, on the shelf, and the money is enough for it. */
  const payable = (o, have) => !!o && ctx.shop.sells(o) && !missing(o, have);

  /** The one star system that answers while the guide is on: where the player is, else where they live. */
  const nearby = (guided) => ctx.shop.nearby({ guided });
  /** Where to buy or rent, by the one rule for shops. With `only` the shops of that star system answer as ctx.shop has it for the guide: as long as one there has it, and the ship finds a pad. */
  const pick = (x, { only = nearby(), ...o } = {}) => ctx.shop.guide({ guided: !!only }, (keep) => ctx.shop.pick(x, { ...o, keep }), (offer) => [offer])[0];
  /** `ask` gets the star system that answers alone while the guide is on. `guided` names it in the answer where the other shops would have given another one, by its `gist`. */
  function guide(o, ask, gist) {
    const only = nearby(options(o).guided);
    const got = ask(only);
    return got && { ...got, guided: only && JSON.stringify(gist(got)) !== JSON.stringify(gist(ask(null))) ? only : null };
  }

  let plain = { of: null }; // the ships by their name, to find the one an edition is a version of
  function versionOf(e) {
    if (e.moduleOf) return { edition: e.name.slice(e.name.indexOf(' with ') + 6), foldInto: e.moduleOf };
    const is = editionOf(e.name);
    if (!is) return { edition: null, foldInto: null };
    if (plain.of !== ctx.m.catalog) plain = { of: ctx.m.catalog, ids: new Map(all().map((s) => [s.name, s.id])) };
    const id = plain.ids.get(is.plain) ?? null;
    return { edition: id && is.mark, foldInto: id };
  }
  /** `rentPick` and `buyPick` are the answer of the one rule for shops, `rentShort` and `short` what is missing to pay them. */
  const shipRow = (e, have = money(), only = nearby()) => {
    const u = uexOf(e);
    const [rentPick, buyPick] = [pick(e, { rent: true, only }), pick(e, { only })];
    return {
      ...row(e), fullName: e.fullName ?? null, cargo: e.cargo ?? e.ship?.cargo ?? null, crewMin: e.ship?.crewMin ?? null, crew: e.ship?.crew ?? null, career: e.ship?.career ?? null, rent: e.rent[0] ?? null,
      flying: !!e.isNew || (u ? !u.is_concept : !!e.ship && e.ship.status !== 'in-concept'), roles: u ? ROLES.filter(([, , flag]) => u[flag]).map(([key]) => key) : [], pad: u?.pad_type ?? null, boxes: u?.container_sizes || null,
      length: e.ship?.length || null, width: e.ship?.width || null, height: e.ship?.height || null,
      rentPick, buyPick, short: missing(buyPick, have), rentShort: missing(rentPick, have), ...versionOf(e),
    };
  };

  /** What a thing costs with the way to it. While nobody knows where the player is, one behind the jump tunnel comes after all others. */
  const reach = (o) => o.total + (!o.flight && o.system !== ctx.shop.home() && !ctx.shop.from() ? BEYOND : 0);
  const far = (s) => { const o = [s.rentPick, s.buyPick].filter(Boolean); return o.length ? Math.min(...o.map((x) => (x.here ? 0 : (x.jumps ?? 1) * 1e4 + (x.minutes ?? 999) + 1))) : Infinity; };
  const SORTS = {
    name: (a, b) => a.name.localeCompare(b.name), price: (a, b) => (a.buy?.price ?? Infinity) - (b.buy?.price ?? Infinity) || a.name.localeCompare(b.name),
    rent: (a, b) => (a.rent?.price ?? Infinity) - (b.rent?.price ?? Infinity) || a.name.localeCompare(b.name), cargo: (a, b) => (b.cargo ?? 0) - (a.cargo ?? 0) || a.name.localeCompare(b.name),
    crew: (a, b) => (a.crewMin ?? a.crew ?? Infinity) - (b.crewMin ?? b.crew ?? Infinity) || (a.crew ?? 0) - (b.crew ?? 0) || a.name.localeCompare(b.name), near: (a, b) => (far(a) === far(b) ? 0 : far(a) - far(b)) || a.name.localeCompare(b.name),
  };
  /** Orders by the offer `of` a thing, where the lower sum of the price and the way decides between equals. What nobody sells comes last. */
  const byOffer = (of) => {
    const open = (x) => { const o = of(x); return o && ctx.shop.sells(o) ? o : null; };
    const least = (key) => (a, b) => { const [x, y] = [open(a)?.[key] ?? Infinity, open(b)?.[key] ?? Infinity]; return x === y ? 0 : x - y; };
    const cheap = (a, b) => least('cost')(a, b) || least('total')(a, b) || a.name.localeCompare(b.name);
    return { cheap, near: (a, b) => (open(b)?.here ?? false) - (open(a)?.here ?? false) || least('jumps')(a, b) || least('minutes')(a, b) || cheap(a, b) };
  };
  /**
   * The list of ships. `box` keeps those that carry boxes of this size, and `unknown` counts the ones with a hold where nobody has written the sizes down.
   * `pay`: 'rent' or 'buy' keeps what a dealer has, `within` what the money is enough for, and `counts` says how many that are. `best` is the one with the lowest sum of price and way.
   * An edition stands under its plain ship (`foldInto`) only where that one is in the list too. By the dealers' prices each stands for itself, for the few that are sold have a dealer of their own.
   */
  function ships(o) {
    const { q = '', role = '', sort = 'name', buyable = false, box = null, isNew = false, pay = null, within = false, guided } = options(o);
    const [have, only] = [money(), nearby(guided)];
    const words = wordsIn(q);
    const found = all().filter((e) => words.every((w) => e.hay.includes(w))).map((e) => shipRow(e, have, only))
      .filter((s) => (!role || s.roles.includes(role)) && (!buyable || s.buy || s.rent) && (isNew !== true || s.isNew));
    const sides = ['rent', 'buy'];
    const offered = (side, enough) => (s) => { const x = s[`${side}Pick`]; return !!x && ctx.shop.sells(x) && (!enough || payable(x, have)); };
    const paid = sides.includes(pay) ? found.filter(offered(pay, within === true)) : found;
    const size = Number(box) > 0 ? String(Number(box)) : null;
    const holds = (s) => !size || !!s.boxes?.split(',').includes(size);
    const rows = paid.filter(holds);
    const there = new Set(rows.map((s) => s.id));
    const under = new Map();
    for (const s of rows) { if (pay || !there.has(s.foldInto)) s.foldInto = null; else under.set(s.foldInto, (under.get(s.foldInto) ?? 0) + 1); }
    for (const s of rows) s.editions = under.get(s.id) ?? 0;
    const orders = pay ? { ...SORTS, ...byOffer((s) => s[`${pay}Pick`]) } : { ...SORTS, cheap: byOffer((s) => s.buyPick).cheap };
    const boxed = found.filter(holds);
    const cheapest = (side) => rows.filter(offered(side, true)).sort((a, b) => reach(a[`${side}Pick`]) - reach(b[`${side}Pick`]))[0]?.id ?? null;
    return {
      rows: rows.sort(Object.hasOwn(orders, sort) ? orders[sort] : SORTS.name), roles: ROLES.map(([key, label]) => ({ key, label })), best: pay ? cheapest(pay) : cheapest('rent') ?? cheapest('buy'),
      counts: { all: boxed.length, ...Object.fromEntries(sides.map((side) => [side, { all: boxed.filter(offered(side)).length, within: boxed.filter(offered(side, true)).length }])) }, unknown: size ? paid.filter((s) => s.cargo > 0 && !s.boxes).length : 0,
    };
  }

  /** Rent it or buy it? `days`: after so many days of renting the price would have been paid. */
  function dealOf({ rentPick, buyPick }, have) {
    const [rent, buy] = [rentPick, buyPick].map((x) => x && ctx.shop.sells(x) && x);
    const how = payable(buy, have) && (!payable(rent, have) || (have != null && buy.cost < have * HARDLY)) ? 'buy' : payable(rent, have) ? 'rent' : buy || rent ? 'save' : null;
    return { how, days: rent && buy ? Math.floor(buy.price / rent.price) : null };
  }

  function ship(id, o) {
    const e = get(id);
    if (!e) return null;
    const u = uexOf(e);
    const own = guide(o, (only) => shipRow(e, money(), only), (s) => [s.rentPick, s.buyPick].map((x) => x && [x.place, x.shop]));
    return {
      ...own, buy: e.buy, rent: e.rent, deal: dealOf(own, money()), facts: e.ship ?? null, quantum: u ? !!u.is_quantum_capable : null, pinned: ctx.book.get().pins.includes(e.id),
      loaners: (e.ship?.loaners ?? []).map((l) => ({ name: l.name, id: (ctx.m.catalog.byId.get(l.uuid) ?? ctx.m.catalog.find('ship', l.name))?.id ?? null })), hasParts: !!e.ship,
    };
  }

  const pageOf = (e) => `ship-${e.ship.uuid}`;
  /** A ship the wiki has no page for yet stands in the newest patch. */
  const newShip = (e) => { const own = ctx.m.update?.details.ships[e.ship.uuid]; return own ? { ...own, image: null, url: null } : null; };
  /** The page as it was saved last, whatever its age. Nobody is asked for it. */
  const kept = (e) => newShip(e) ?? [createStore(path.join(ctx.dir, 'details')).read(pageOf(e))?.data].find(isShipPage) ?? null;
  const load = async (e, saved = false) => {
    const own = saved ? kept(e) : newShip(e);
    const got = own || saved ? { data: own, error: null } : await fromWiki(e);
    if (got.data) seen().set(e.id, got.data.slots);
    return got;
  };
  const fromWiki = (e) => ctx.onDemand(pageOf(e), { maxAge: KEPT, tag: ctx.wikiTag(LAYOUT), old: true }, async () => {
    const d = await ctx.web.wikiDetail('vehicles', e.ship.uuid);
    const page = { slots: getSlots(d), extras: extras(d), image: d.images?.[0]?.thumbnail_url ?? null, description: String(d.description?.en_EN ?? d.game_description?.en_EN ?? '').trim() || null, url: d.web_url ?? null };
    seen().set(e.id, page.slots); // it may come behind an old one that was the answer already
    return page;
  });
  /** Guns, turning and missiles are in the newest patch's own files, so those numbers go before the wiki's. */
  const extrasOf = ({ ship: own }, x) => {
    const { guns = null, turrets = null, turn = null, missiles = null } = own;
    const news = { ...(guns || turrets ? { guns, turrets } : null), ...(turn && { turn }), ...(missiles && { missiles }) };
    return x || Object.keys(news).length ? { ...x, ...news } : null;
  };

  let at = { of: null };
  /** The slots of the ships that were looked at, by the id of the ship. */
  const seen = () => { if (at.of !== ctx.m) at = { of: ctx.m, slots: new Map(), drawbacks: null }; return at.slots; };
  /** The slots of a ship without asking anybody: null when its page was never opened. */
  function slotsOf(id) {
    const e = get(id);
    if (!e?.ship) return null;
    if (!seen().has(id)) seen().set(id, kept(e)?.slots ?? null);
    return seen().get(id);
  }
  /** The ship as { id, name } while there is a page of it that nobody has asked for yet: what a "Look it up" is for, shipPlan() asks. */
  const unasked = (id) => { const e = get(id); return e?.ship && !slotsOf(id) ? { id: e.id, name: e.name } : null; };
  /** What the player noted for a ship, { slotId: partId }, as far as the parts are still in the lists. */
  const fittedIn = (id) => Object.fromEntries(Object.entries(ctx.book.get().fitted?.[get(id)?.moduleOf ?? id] ?? {}).filter(([, part]) => ctx.m.catalog.byId.has(part)));

  /** Mining lasers and modules do more than the numbers that are compared here: does the part take something away compared with what is there, or with nothing? */
  function takes(part, { part: there, empty }) {
    seen();
    at.drawbacks ??= new Map(miningGear(ctx.m.raw, ctx.m.catalog).map((g) => [g.name, g.effects]));
    const [mine, its] = [part, there].map((x) => (x && at.drawbacks.get(x.name)) || []);
    const n = (list, key) => list.find((x) => x.key === key)?.n ?? 0;
    if (empty && part.stats.some((m) => m.unit === '×' && m.better === 'high' && m.value < 1)) return true; // times less than one
    return [...mine, ...its].some(({ key, better }) => (n(mine, key) - n(its, key)) * (better === 'high' ? 1 : -1) < 0);
  }
  /** The groups of equal slots of a ship, each with what is in it now and everything that fits. */
  function groupsOf(id, slots) {
    const { catalog } = ctx.m;
    return groupSlots(slots, fittedIn(id)).map((g) => {
      const slot = slots.find((s) => s.id === g.slots[0]);
      const part = catalog.byId.get(g.partId) ?? stockOf(slot, catalog);
      return { ...g, part: part && { id: part.id, name: part.name, stats: part.stats }, empty: !part && !slot.stockName, ups: getUpgrades(slot, catalog, g.fitted ? g.partId : null) };
    });
  }
  /** The same part costs different sums at different places, so of equally strong ones the first is the one with the lowest sum of price and way. */
  const strongest = byNumbers(({ offer }) => (offer && ctx.shop.sells(offer) ? reach(offer) : offer ? Number.MAX_VALUE : Infinity));
  ctx.hangar = { row: shipRow, all, nearby, guide, pick, reach, byOffer, strongest, load: async (id, saved) => { const e = get(id); return e?.ship ? load(e, saved) : null; }, slotsOf, unasked, fittedIn, groupsOf, takes, payable, fits: (part, slot) => !!fits(part?.component, slot) };

  /** Slots, picture and text. The first look at a ship asks the wiki; after that it is saved. `fitted` is the part the player noted. */
  async function shipMore(id) {
    const e = get(id);
    if (!e?.ship) return null;
    const got = await load(e);
    const noted = fittedIn(id);
    const slots = (got.data?.slots ?? []).map((s) => {
      const stock = stockOf(s, ctx.m.catalog);
      const own = ctx.m.catalog.byId.get(noted[s.id]);
      return { ...s, outer: s.outer ?? null, stock: stock ? { ...row(stock), stats: stock.stats } : null, fitted: own ? { ...row(own), stats: own.stats } : null };
    });
    return { id: e.id, slots, extras: extrasOf(e, got.data?.extras), image: got.data?.image ?? null, description: got.data?.description ?? null, url: got.data?.url ?? null, error: got.error };
  }

  /** Up to three ships side by side, each with the shop to go to. With `more` also what only their pages on the wiki say, which can take a moment. */
  async function shipCompare(ids, more = false, o) {
    const picked = [...new Set([ids].flat())].map(get).filter(Boolean).slice(0, SIDE);
    const ships = await Promise.all(picked.map(async (e) => {
      const { id, name, what, maker, isNew, cargo, crewMin, crew, flying, pad, roles, facts: f, buyPick, rentPick, guided } = ship(e.id, o);
      const { guns = null, turrets = null, turn = null, missiles = null, bed = null, seats = null, storage = null, dollars = null } = (f && extrasOf(e, more === true ? (await load(e)).data?.extras : null)) ?? {};
      const now = (x) => (x && ctx.shop.sells(x) ? x.price : null); // what somebody asked for it long ago wins nothing
      return {
        id, name, what, maker, isNew, cargo, crewMin, crew, flying, pad, roles, box: e.box ?? null, buy: buyPick, rent: rentPick, buyPick, rentPick, price: now(buyPick), rentPrice: now(rentPick), guided, claim: f?.claim?.minutes ?? null,
        ...Object.fromEntries(['shield', 'armor', 'health', 'scm', 'max', 'quantumSpeed', 'quantumRange', 'ore', 'length', 'width', 'height'].map((key) => [key, f?.[key] || null])), guns, turrets, turn, missiles, bed, seats, storage, dollars,
      };
    }));
    const none = ({ ore, roles }) => ore ?? (roles.includes('mining') ? null : 0); // only what is made for mining may have a hold for ore that nobody has listed
    return { ships, best: bestOf(ships.map((x) => ({ ...x, ore: none(x) })), { high: HIGH, low: LOW }), guided: ships.find((x) => x.guided)?.guided ?? null };
  }

  /**
   * Everything that fits one slot, best first, each number set against the part that is there (`isStock`): the one the ship came with, or the one the player noted.
   * `is`: yours, better (in its first number, and worse in none), trade (better, but it takes something for it) or less. `by` is the number that speaks for it and that `gain` is about. What is `less` and has one
   * is the same in the first number, better in that one and worse in none. `pick` is for all equal slots together, `best` the one to take, and `get` the way to what no shop has.
   */
  async function upgrades(id, slotId, o) {
    const e = get(id);
    const only = nearby(options(o).guided);
    const near = (x, how) => pick(x, { ...how, only });
    if (!e?.ship) return [];
    const slots = (await load(e)).data?.slots ?? [];
    const g = groupsOf(id, slots).find((x) => x.slots.includes(slotId));
    if (!g) return [];
    const { groups: [{ best }] } = planOf([g], { pick: near, money: money(), takes });
    return g.ups.map((u) => ({ ...u, offer: near(u.entry.buy, { count: g.count }) })).sort(strongest).map(({ offer, ...u }) => {
      const sold = !!offer && ctx.shop.sells(offer);
      const { is, by } = u.isStock ? { is: 'yours', by: null } : against(u, g, takes);
      return { ...row(u.entry), isStock: u.isStock, ...(u.fromYard && { fromYard: true }), metrics: u.metrics, is, by: by?.key ?? null, pick: offer, sold, gain: g.empty ? null : gainOf(by ?? u.metrics[0]), best: u.entry.id === best?.id, get: sold ? null : ctx.api.howToGet?.(u.entry.id) ?? null };
    });
  }

  return { api: { ships, ship, shipMore, shipCompare, upgrades } };
};
