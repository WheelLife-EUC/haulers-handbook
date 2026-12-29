'use strict';
const { search, nearest, withoutOne } = require('../data/search');
const { searchPlaces } = require('../data/places');
const { cstoneUrl } = require('../data/cstone');
const { gearStats } = require('../data/gear');
const { norm } = require('../data/text');
const { jobKind } = require('../data/labels');
const { oreKey } = require('../data/deposits');
const { titleFor, payAcross, missionTips, kindOf } = require('../data/missions');
const { BUILT_IN } = require('../data/goals-builtin');
const { newest } = require('../data/stops');
const { FULL } = require('../data/worth');
const { createMatcher } = require('../hover/matcher');
const { row, options, DAY, canSell, pieceOf } = require('./shape');

const RECENT = 1800000; // whoever was seen somewhere longer ago than this may be anywhere by now
const isUuid = (id) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id ?? '');
const slimItem = (i) => ({
  stats: gearStats(i), description: String(i.description?.en_EN ?? '').trim() || null, image: i.images?.[0]?.thumbnail_url ?? null, url: i.web_url ?? null,
});

// The access cards that a built-in goal is about, by its id. Nobody buys them, so this is all they are good for.
const CARDS = [[/^(DCHS-0[1-7] |PYAM (Supervisor Keycard|Security Keycard \(Level)|Crypt Keycard)/, 'exec-hangar'], [/^(Maintenance|Data Processing|Specimen Cache|Infirmary) Access: /, 'worm'], [/^(Laser Activation|PAF Security) Keycard/, 'align-mine'], [/^QV Airlock Access Card/, 'tech-smugglers']];
const goalFor = (e) => { const id = CARDS.find(([name]) => name.test(e.name))?.[1]; const g = id && BUILT_IN.find((x) => x.id === id); return g ? { id, title: g.title } : null; };

module.exports = (ctx) => {
  const get = (id) => ctx.m.catalog.byId.get(id) ?? null;

  /**
   * The shops of a thing by the one rule for all prices: `best` as worth() has it, `sell` the same, or its last report where no price counts, and `buy` its buy.pick.
   * `guided` is about the selling: the name of the own star system where "Guide me" gave another answer. In `o` it goes before the switch, as in worth().
   */
  function shops(e, o) {
    const { guided: wish } = options(o);
    const [[got], guided] = ctx.shop.answers(e, ['best'], { guided: wish });
    const [[buy]] = ctx.shop.answers(e, ['pick'], { guided: wish, amount: 1 });
    return { best: got?.offer ?? null, sell: got?.offer ?? newest(e.sell), buy, guided };
  }
  /** What one unit brings between two of these shops, and when the older of the two prices was reported. A seller who has nothing left brings nothing. */
  const between = (from, to) => (from && to && ctx.shop.sells(from) && to.price > from.price ? { profit: to.price - from.price, profitAt: Math.min(from.updatedAt, to.updatedAt) } : { profit: null, profitAt: null });
  /** The most that one unit can bring: bought where it costs least, sold at the best shop. */
  function gain(e, best, o) {
    const [[from]] = ctx.shop.answers(e, ['cheapest'], { guided: options(o).guided });
    return { from, ...between(from, best) };
  }

  /** What is paid where the player is, going by the game: the price that counts there, else the report of a shop that is full, or an older one. Null when the place isn't known, or nobody there buys it. */
  function sellHere(e) {
    const here = ctx.game?.here();
    if (!here || here.around || ctx.now() - here.seen >= RECENT) return null;
    const from = { place: here.at, system: here.system };
    const there = e.sell.filter((o) => ctx.shop.flight(o, { from })?.here);
    const counts = ctx.shop.counted(e);
    const best = ctx.shop.best(there.filter((o) => counts.includes(o)), { from, illegal: e.illegal })?.offer;
    return (best && there.find((o) => o.terminalId === best.terminalId)) ?? there.find(canSell) ?? there[0] ?? null;
  }

  function oreOf(e) {
    if (e.kind !== 'commodity') return null;
    const key = oreKey(e.name);
    return ctx.m.ores.find((o) => o.key === key || o.entryId === e.id) ?? null;
  }

  /** Of a trade with a random prize: out of how many sets it draws, and whether the thing is only in one that hardly ever comes up. */
  const luck = (t, same) => (t.sets ? { of: t.sets.filter((s) => !s.rare).length, rare: !t.sets.some((s) => !s.rare && s.items.some(same)) } : null);
  const needsShops = (e) => !!e.cstoneId && !e.buy.some((o) => o.source === 'UEX' && !o.sight);
  const lootOf = (e) => ctx.m.raw.gameLoot?.[e.uuid] ?? ctx.m.raw.gameLoot?.[e.cstoneId] ?? [];
  const wikiId = (e) => (isUuid(e.uuid) ? e.uuid : isUuid(e.cstoneId) ? e.cstoneId : null);
  /** How many of these blueprints make which kind of thing, the most first, in the words that blueprints() has. */
  const kindsOf = (list) => [...Map.groupBy(list, (b) => ctx.craft.whatOf(b))].map(([what, all]) => ({ what, count: all.length })).sort((a, b) => b.count - a.count || a.what.localeCompare(b.what));

  ctx.entry = entry;
  function entry(id) {
    const e = get(id);
    if (!e) return null;
    const uses = ctx.m.uses.get(norm(e.name)) ?? ctx.m.uses.get(oreKey(e.name));
    const same = (x) => x.entryId === e.id;
    const { best, sell } = shops(e);
    const { profit, profitAt } = gain(e, best);
    return {
      ...row(e), piece: pieceOf({ ...e, sell: [sell] }), code: e.code ?? null, risks: e.risks ?? [], fullName: e.fullName ?? null, glance: ctx.kit?.glance(e) ?? [], stats: ctx.kit?.stats(e) ?? e.stats, buy: e.buy, sell: e.sell, rent: e.rent, here: sellHere(e), hereAt: ctx.game?.here()?.seen ?? null, profit, profitAt,
      blueprint: ctx.m.catalog.blueprints.get(e.blueprintId) ?? null, goal: goalFor(e),
      usedIn: { count: uses?.list.length ?? 0, kinds: kindsOf(uses?.list ?? []), list: (uses?.list ?? []).slice(0, 12), key: uses ? norm(uses.name) : null },
      wanted: ctx.m.trades.flatMap((t) => t.wants.filter(same).map((w) => ({ uuid: t.uuid, title: t.title, count: w.count, scu: w.scu, prize: t.sets ? 'a random prize' : t.gives[0]?.name ?? null }))),
      prizeFor: ctx.m.trades.filter((t) => t.gives.some(same)).map((t) => ({ uuid: t.uuid, title: t.title, luck: luck(t, same) })),
      ore: oreOf(e)?.key ?? null, pinned: ctx.book.get().pins.includes(e.id), cstone: e.cstoneId ? cstoneUrl(e.cstoneId) : null,
      more: needsShops(e) || (e.kind === 'item' && !!wikiId(e)),
    };
  }

  /** The slower half of an entry: shops from CStone where UEX has none, and stats from the item's own wiki record. */
  async function entryMore(id) {
    const e = get(id);
    if (!e) return null;
    const uuid = wikiId(e);
    const gear = ctx.m.update?.details.gear ?? {}; // what the wiki doesn't know yet
    const newGear = gear[e.uuid] ?? gear[e.cstoneId];
    const [shops, item] = await Promise.all([
      needsShops(e) ? ctx.onDemand(`cstone-${e.cstoneId}`, { maxAge: 3 * DAY }, async () => ({ rows: await ctx.web.fetchCstonePage(e.cstoneId) })) : null,
      newGear ? { data: newGear } : e.kind === 'item' && uuid && !e.isNew ? ctx.onDemand(`item-${uuid}`, { maxAge: 90 * DAY, tag: ctx.wikiTag() }, async () => slimItem(await ctx.web.wikiDetail('items', uuid))) : null,
    ]);
    const live = get(id) ?? e; // prices may have been refreshed while this was loading
    if (shops?.data) ctx.sights.beside(live, () => ctx.m.catalog.addShops(live, shops.data, ctx.now()));
    return {
      id, buy: live.buy, stats: item?.data?.stats ?? [], description: item?.data?.description ?? null, image: item?.data?.image ?? null, url: item?.data?.url ?? null, found: lootOf(e),
      errors: [shops?.error, item?.error].filter(Boolean),
    };
  }

  // One matcher per set of data; making it takes a moment, so it waits until the first read.
  let matcher = null;
  let madeFrom = null;
  function names() {
    const { catalog, byTitle } = ctx.m;
    const missions = ctx.settings.get().hoverMissions;
    if (madeFrom !== catalog || matcher.missions !== missions) {
      const known = new Map();
      for (const e of [...catalog.list].sort((a, b) => b.sell.length + b.buy.length - a.sell.length - a.buy.length)) for (const { key, name } of [e, ...(e.also ?? [])]) if (!known.has(key)) known.set(key, { id: e.id, name, size: e.size });
      if (missions) for (const [title, m] of byTitle) if (!/\[|\([a-z-]+\)/.test(title) && title.length > 9 && !known.has(norm(title))) known.set(norm(title), { id: `mission:${m.uuid}`, name: title });
      matcher = { ...createMatcher([...known.values()]), missions };
      madeFrom = catalog;
    }
    return matcher;
  }
  /** The thing the mouse is on, and everything known that can be read. */
  const identify = ctx.identify = (lines, cursor) => names().match(lines, cursor);
  const identifyAll = (lines, cursor) => names().all(lines, cursor);
  /** The thing whose own box the inventory shows. `id` is null if nothing is known by the `title` in it. No ship lies in there, only its liveries and racks, whose names begin like that. */
  const identifyBox = (lines) => {
    const hit = names().own(lines);
    return hit?.id && !['item', 'commodity'].includes(get(hit.id)?.kind) ? { ...hit, id: null, score: null } : hit;
  };

  const shipStats = ({ cargo, ship }) => [
    { label: 'Cargo', value: cargo, unit: ' SCU' }, { label: 'Shield', value: ship?.shield }, { label: 'Armor', value: ship?.armor }, { label: 'Hull', value: ship?.health },
  ].filter((s) => s.value != null);

  /** The other places to sell at: first those that count, the best of them first, then the full ones and the older reports as the list has them. Two counters of one place would look like the same line twice, and where the ship finds no pad is no way out. */
  function others(e, first, known, guided) {
    const by = ctx.shop.tie({ illegal: e.illegal });
    const counts = ctx.shop.counted(e, { keep: guided }).map((o) => ({ ...o, flight: ctx.shop.flight(o) })).sort((a, b) => b.price - a.price || by(a, b));
    const at = (o) => `${o.system}|${o.place}`;
    const seen = new Set([at(first)]);
    return [...counts, ...known].filter((o) => !seen.has(at(o)) && ctx.shop.lands(o) && seen.add(at(o)));
  }
  /** Each look of the panel stays with the shop right here as soon as it pays as much as the first one. Where the rule sends the player elsewhere all the same, they would name another shop than the page. */
  const rivals = (here, first) => here.terminalId !== first.terminalId && here.price >= first.price && (!here.old || first.old) && here.stockCode !== FULL;

  /** What the hover panel shows. Short on purpose: it sits over the game. The first of `sell`, `buy` and `rent` are the shops that worth() and offers() name. */
  function card(id) {
    if (String(id).startsWith('mission:')) {
      const named = ctx.m.missions.get(id.slice(8));
      if (!named) return null;
      const { m, like } = ctx.you.byTitle(named); // several jobs can share the title that was read
      const { can, says, miss } = ctx.you.check(m);
      return { id: `mission:${m.uuid}`, kind: 'mission', name: titleFor(m), line: [m.faction ?? m.giver, jobKind(kindOf(m))].filter(Boolean).join(', '), illegal: !!m.illegal, pay: payAcross(like), can, says, miss, warn: ctx.warn.before([m, ...like.filter((x) => x !== m)]), tips: missionTips({ ...m, illegal: false }).slice(0, 4).map((t) => t.text), uuid: m.uuid };
    }
    const e = entry(id);
    if (!e) return null;
    const line = [ctx.kit?.packOf(get(id)) ?? e.what, e.size != null ? `size ${e.size}` : null, e.grade ? `grade ${e.grade}` : null, e.itemClass].filter(Boolean).join(', ');
    const notes = [];
    if (e.wanted.length) { const [w] = e.wanted; notes.push(`Wikelo wants ${w.scu ? `${w.scu} SCU` : w.count ?? 'some'} for ${w.prize ?? w.title}${e.wanted.length > 1 ? `, and in ${e.wanted.length - 1} more trade${e.wanted.length > 2 ? 's' : ''}` : ''}`); }
    if (e.goal) notes.push(`Keep it for the goal "${e.goal.title}"`);
    if (e.usedIn.count) notes.push(`Crafting material for ${e.usedIn.count} blueprint${e.usedIn.count === 1 ? '' : 's'}`);
    if (e.blueprint) notes.push(ctx.book.get().owned.includes(e.blueprint.uuid) ? 'You own the blueprint for this' : 'A blueprint exists for this');
    if (!e.sell.length && !e.buy.length && e.lootable) { const [spot] = lootOf(get(id)); notes.push(spot ? `Found as loot: ${spot.where}` : 'Found as loot'); }
    const { best, sell: first, buy, guided } = shops(get(id));
    const known = guided ? e.sell.filter((o) => o.system === guided) : e.sell; // "Best of 5 places" is counted from these
    const here = ctx.game?.here()?.live ? e.here : null;
    return {
      id: e.id, kind: e.kind, name: e.name, line, illegal: e.illegal, sell: first ? [first, ...others(e, first, known, guided)].slice(0, 3) : [], guided, sells: known.length, piece: e.piece, offers: known, usualSell: e.usualSell,
      here: here && rivals(here, first) ? null : here, buy, rent: ctx.shop.answers(e, ['pick'], { rent: true })[0][0], profit: e.kind === 'commodity' ? between(buy, best).profit : null,
      glance: e.glance, stats: e.kind === 'ship' ? shipStats(get(id)) : e.glance.length ? [] : e.stats.slice(0, 4), risks: e.risks, notes, more: e.more, pinned: e.pinned,
    };
  }

  /** A card to try the looks of the panel with: cargo that players know, or else any that somebody buys. */
  function sample() {
    const cargo = ctx.m.catalog.list.filter((e) => e.kind === 'commodity' && e.sell.length);
    return card((cargo.find((e) => e.id === 'commodity|agricium') ?? cargo[0])?.id);
  }

  /** A row of a list with the shops of the one rule. */
  const priced = (e, o) => ({ ...row(e), ...shops(e, o) });
  /** The same as a hit of the search, with a word that tells it from others with nearly the same name. */
  ctx.hit = (e, o) => {
    const side = ctx.shop.kindOf(e);
    return { ...priced(e, o), tag: side === 'raw' ? 'raw ore' : side === 'refined' ? 'refined' : e.illegal ? 'illegal' : e.size != null ? `size ${e.size}` : null };
  };
  /** An ore stands there with both its sides: right after the raw one the refined one, or the other way round. */
  function bothSides(list) {
    const { byId } = ctx.m.catalog;
    return [...new Set(list.flatMap((e) => { const twin = byId.get(ctx.api.worth(e.id)?.twin); return twin ? [e, twin] : [e]; }))];
  }
  /** What somebody typed. Where no name fits, the names that come closest, marked `near`. With `sell` it is for a list of things to sell: no ships, and each hit with its best price. */
  function find(q, o) {
    const { catalog } = ctx.m;
    const { kind, limit = 60, sell } = options(o);
    const plain = (e) => { const { sell: to, buy } = shops(e, o); return { ...row(e), sell: to, buy }; };
    const say = sell === true ? (e) => ctx.hit(e, o) : plain;
    const only = { kind, ships: sell !== true };
    const all = (list) => (sell === true ? bothSides(list) : list).slice(0, limit);
    const hits = search(catalog, q, { limit, ...only });
    if (hits.length) return all(hits).map(say);
    const near = nearest(catalog, q, only);
    const other = near.length || searchPlaces([...ctx.m.places, ...ctx.m.spots], q, { limit: 1 }).length ? near : withoutOne(catalog, q, only); // for the name of a place no part of it
    return all(other).map((e) => ({ ...say(e), near: true }));
  }

  return {
    api: {
      search: find,
      /** All gear that a shop buys, the dearest first, and last what no price counts for. */
      sellable: (o) => ctx.m.catalog.list.filter((e) => e.kind === 'item' && e.sell.length).map((e) => ({ ...priced(e, o), found: lootOf(e)[0]?.where ?? null })).sort((a, b) => !a.best - !b.best || b.sell.price - a.sell.price),
      /** All cargo, the dearest first. Here `buy` is the lowest price, for `profit` is the most that one SCU can bring. */
      cargo: (o) => ctx.m.catalog.list.filter((e) => e.kind === 'commodity').map((e) => { const x = priced(e, o); const { from, ...most } = gain(e, x.best, o); return { ...x, buy: from, ...most }; }).sort((a, b) => (b.sell?.price ?? -1) - (a.sell?.price ?? -1) || a.name.localeCompare(b.name)),
      entry, entryMore, card,
    },
    hover: { identify, identifyAll, identifyBox, card, sample, entryMore }, // `card` stands in both: Settings shows the panel as the game would
  };
};
