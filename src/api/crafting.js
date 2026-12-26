'use strict';
const { norm } = require('../data/text');
const { wordsIn } = require('../data/search');
const { plainType, whatIs } = require('../data/labels');
const { smallKind } = require('../data/kit');
const { slimBlueprintDetail, realEffects } = require('../data/blueprints');
const { titleFor, kindOf, comesOnce, CAN } = require('../data/missions');
const { R } = require('../data/worth');
const { row, options, DAY } = require('./shape');

module.exports = (ctx) => {
  const owned = () => new Set(ctx.book.get().owned);
  const fine = (can) => ctx.you.fine(can);
  /** What every row needs: the blueprints of the player, who gives which, and what making costs (ctx.workshop in api/outfit.js) with the shops of the star system `only`, or of all. */
  const facts = (only) => ({ mine: owned(), from: sources(), shop: ctx.workshop(only) });
  /** What it makes, in a word. The lists file a tractor beam for the hand under the guns, so the thing itself is asked. */
  const whatOf = (b) => { const e = entryOf(b); return e ? smallKind(e.name, whatIs(e)) : plainType(b.type); };
  const brief = (x) => x && { id: x.id, name: x.name };
  /** `make`, `shop`, `instead`, `better`, `fitted`, `missing` and `saves` (`worth` is the same number) are those of makeOrBuy(), `old` is the older one of the two prices. `can`, `of` and `always` are what the best of its jobs says, and `illegal` that only jobs against the law would give it. */
  function line(b, { mine, from, shop }) {
    const { answer, make, missing, shop: offer, instead, better, fitted, itself, saves, upTo, old, fits, misfit, inShip } = shop.of(b);
    const { jobs = 0, can = null, of = null, always = false, illegal = false } = from?.get(b.uuid) ?? {};
    const x = {
      uuid: b.uuid, name: b.name, type: plainType(b.type), what: whatOf(b), size: entryOf(b)?.size ?? null, time: b.time, seconds: b.seconds, isDefault: b.isDefault, missionCount: from ? jobs : b.missionCount,
      ingredients: b.ingredients, entryId: b.entryId ?? null, owned: b.isDefault || mine.has(b.uuid), isNew: !!b.isNew,
      answer, make, missing: missing.map(({ name, scu, count }) => ({ name, scu, count })), shop: offer, instead, better: brief(better), fitted: brief(fitted), saves, worth: saves, upTo, old: old && offer?.updatedAt ? Math.min(old, offer.updatedAt) : old ?? offer?.updatedAt ?? null, sold: !!itself, can, of, always, illegal, fits, misfit, inShip,
    };
    return { ...x, group: x.owned ? 'have' : fine(can) ? (fits && !inShip ? 'fits' : 'open') : illegal ? 'illegal' : can ?? (x.missionCount ? 'given' : 'nojob') };
  }

  /** Copies of a job for other places count as one. */
  const jobKey = (m, chance) => `${titleFor(m)}|${m.faction ?? m.giver ?? null}|${chance}`;
  let handed = { of: null };
  /** The pools of the newest patch by the blueprint they hold. Null as long as its files are not there: then nobody knows which job gives what. */
  function pools() {
    if (!ctx.m.update) return null;
    if (handed.of !== ctx.m) handed = { of: ctx.m, by: Map.groupBy(Object.values(ctx.m.update.pools).flatMap((p) => p.blueprints.map((id) => ({ id, p }))), (x) => x.id), given: new Map() };
    return handed;
  }
  /** The jobs that hand out a blueprint, { list, count }. No rank and no ship counts for it, so it is worked out once for each set of data, and only for what is asked for. */
  function givers(uuid) {
    const { by, given } = pools();
    if (!given.has(uuid)) {
      const list = (by.get(uuid) ?? []).flatMap(({ p }) => p.jobs.map(([id, chance]) => ({ m: ctx.m.missions.get(id), chance })).filter(({ m }) => m && !m.off).map(({ m, chance }) => ({ key: jobKey(m, chance), uuid: m.uuid, chance, of: p.blueprints.length, illegal: !!m.illegal })));
      given.set(uuid, { list, count: new Set(list.map((x) => x.key)).size });
    }
    return given.get(uuid);
  }
  /** How many jobs give a blueprint. */
  const jobsOf = (uuid) => (pools() ? givers(uuid).count : ctx.m.catalog.blueprints.get(uuid)?.missionCount) ?? 0;
  let given = { of: null };
  /**
   * What the jobs of each blueprint are for this player, { uuid: { jobs, can, of, always, odds, illegal } }: how many there are, how open the best of them is, out of how many blueprints that one gives one,
   * whether it always is this one, and how likely one run of a job they can take brings it. While the player wants only legal ones, those against the law count for none of that, and `illegal` says that they are the only ones that would do it. Null where pools() is.
   */
  function sources() {
    const all = pools();
    if (!all) return null;
    const looks = ctx.you.looked();
    const legal = ctx.shop.legalOnly();
    if (given.of === looks && given.legal === legal) return given.by;
    const topOf = (list) => { const can = CAN.find((c) => list.some((x) => x.can === c)); return { can: can ?? null, best: list.filter((x) => (fine(can) ? fine(x.can) : x.can === can)) }; };
    const sum = ({ list: jobs, count }) => {
      const list = jobs.map((x) => ({ ...x, can: looks.get(x.uuid).can }));
      const [any, own] = [topOf(list), topOf(legal ? list.filter((x) => !x.illegal) : list)];
      const { can, best } = own;
      const illegal = !best.length || (fine(any.can) && !fine(can)) || best.every((x) => x.illegal);
      return { jobs: count, can, of: best.length ? Math.min(...best.map((x) => x.of)) : null, always: best.some((x) => x.of === 1 && x.chance === 100), odds: fine(can) ? Math.max(...best.map((x) => x.chance / 100 / x.of)) : 0, illegal, hidden: fine(any.can) && !fine(can) };
    };
    given = { of: looks, legal, by: new Map([...all.by.keys()].map((id) => [id, givers(id)]).filter(([, x]) => x.count).map(([id, x]) => [id, sum(x)])) };
    return given.by;
  }

  const entryOf = (b) => ctx.m.catalog.byId.get(b.entryId);
  const SHOW = {
    all: () => true, owned: (b) => b.owned, missing: (b) => !b.owned, default: (b) => b.isDefault, jobs: (b) => b.missionCount > 0, new: (b) => b.isNew, open: (b) => fine(b.can) && !b.owned,
    worth: (b) => b.saves >= R.LITTLE, nosale: (b) => !entryOf(b)?.buy.length && !entryOf(b)?.cstoneSold,
  };
  /** In this order the groups stand below each other. */
  const GROUPS = { have: 'You have', fits: 'Fits your ship', open: 'You can get', ask: 'Your rank is not known yet', given: 'A job gives it', no: 'Not open to you yet', illegal: 'Only from illegal jobs', nojob: 'No job known' };
  const LAST = 1e12;
  /** "Up to" something, where the price of a material is missing, is less sure than a sum but more than nothing, so it stands between the two. */
  const sure = (b) => (b.saves > 0 ? 2 : b.upTo > 0 ? 1 : 0);
  const bySaved = (a, b) => sure(b) - sure(a) || (b.saves ?? b.upTo ?? -LAST) - (a.saves ?? a.upTo ?? -LAST);
  const SORTS = { saves: bySaved, worth: bySaved, time: (a, b) => (a.seconds || LAST) - (b.seconds || LAST), jobs: (a, b) => b.missionCount - a.missionCount };
  /** A few are in the game twice, the same in every way. One row stands for both: the one the player has, if any. */
  function noTwins(list) {
    const same = Map.groupBy(list, (b) => JSON.stringify([b.name, b.type, b.size, b.seconds, b.missionCount, b.ingredients.map((i) => [i.name, i.scu, i.count])]));
    return [...same.values()].map((group) => group.find((b) => b.owned) ?? group[0]);
  }
  /** How many of a list there are, and how many of these a job gives that the player can take. */
  const counts = (list) => ({ count: list.length, open: list.filter(SHOW.open).length });
  /**
   * The list of blueprints. Views: 'worth' has those that make a thing for clearly less than a shop asks for one that is as good, without the fabricator, and 'nosale' those of things no shop has.
   * With `grouped` what fits the own ship and can be had stands on top, then what else can be had, and so on, each group in the order asked for. `views` and `materials` count what each filter alone would show.
   * `guided` is the star system whose shops alone count, while "Guide me" is on (o.guided goes before the switch). `hidden` are those that would be `open` if the player did not want legal jobs only. `ship` is the one that `fits` goes by.
   */
  function blueprints(o) {
    const { q = '', type = '', show = 'all', material = '', sort = 'name', limit = 200, grouped = false, guided: wish } = options(o);
    const words = wordsIn(q);
    const guided = ctx.hangar.nearby(wish);
    const known = facts(guided);
    const every = noTwins(ctx.m.blueprints.map((b) => line(b, known)));
    const key = norm(material);
    const view = Object.hasOwn(SHOW, show) ? SHOW[show] : SHOW.all;
    const asked = (b) => (!type || b.type === type) && (!key || b.ingredients.some((i) => norm(i.name) === key)) && (!words.length || words.every((w) => norm(`${b.name} ${b.type}`).includes(w)));
    const hits = every.filter((b) => view(b) && asked(b));
    if (Object.hasOwn(SORTS, sort)) hits.sort(SORTS[sort]);
    const groups = Map.groupBy(hits, (b) => b.group);
    const { shipId, shipName: ship } = ctx.coach.player();
    const labels = { ...GROUPS, ...(ship && { fits: `Fits your ${ship}` }), ...(groups.has('fits') && { open: 'Others you can get' }) };
    const order = Object.keys(GROUPS).filter((k) => groups.has(k));
    const uses = Map.groupBy(every.flatMap((b) => [...new Set(b.ingredients.map((i) => norm(i.name)))].map((k) => [k, b])), ([k]) => k);
    return {
      rows: (grouped === true ? order.flatMap((k) => groups.get(k)) : hits).slice(0, limit), total: hits.length, open: hits.filter(SHOW.open).length, all: every.length, ownedCount: every.filter((b) => b.owned).length,
      guided, ship: shipId ? { id: shipId, name: ship } : null, hidden: show === 'open' ? every.filter((b) => !b.owned && known.from?.get(b.uuid)?.hidden && asked(b)).length : 0,
      groups: order.map((k) => ({ key: k, label: labels[k], count: groups.get(k).length })), views: Object.fromEntries(Object.entries(SHOW).map(([k, is]) => [k, counts(every.filter(is))])),
      types: [...Map.groupBy(every, (b) => b.type)].map(([name, list]) => ({ name, count: list.length })).sort((a, b) => a.name.localeCompare(b.name)),
      materials: [...ctx.m.uses].map(([k, u]) => ({ key: k, name: u.name, ...counts((uses.get(k) ?? []).map(([, b]) => b)) })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  /** `guided` as in worth(): the own star system, where its shops gave another answer than all. */
  function blueprint(uuid, o) {
    const b = ctx.m.catalog.blueprints.get(uuid);
    return b ? ctx.hangar.guide(o, (only) => page(b, only), ({ answer, make, shop, shopPrice }) => [answer, make, shop?.system, shop?.place, shop?.cost, shopPrice?.place]) : null;
  }
  function page(b, only) {
    const e = entryOf(b);
    const known = facts(only);
    const { make, missing, old } = known.shop.of(b);
    const link = (i) => ({ ...i, entryId: (ctx.m.catalog.find('commodity', i.name) ?? ctx.m.catalog.find('item', i.name))?.id ?? null, ore: ctx.m.ores.find((x) => norm(x.refinedName) === norm(i.name) || x.key === norm(i.name))?.key ?? null });
    return {
      ...line(b, known), ingredients: b.ingredients.map(link), cost: { total: make, unknown: missing.map((m) => m.name), updatedAt: old },
      item: e ? row(e) : null, shopPrice: e ? ctx.hangar.pick(e, { only, amount: 1 }) : null, stats: e?.stats ?? [],
    };
  }

  /** What the player can take first, then by chance. */
  const byReach = (a, b) => ctx.you.fine(b.can) - ctx.you.fine(a.can) || (b.chance ?? 0) - (a.chance ?? 0) || a.title.localeCompare(b.title);
  const betterOf = (a, b) => CAN.indexOf(a.can) - CAN.indexOf(b.can) || a.once - b.once || a.of - b.of;
  /** The jobs that hand out a blueprint in the newest patch. Of several versions of a job a row shows one, and says of this one whether it comes only `once` and out of how many it gives one. `again` counts those of the `copies` that come again. */
  function giversOf(uuid) {
    const jobs = new Map();
    const { missions } = ctx.m;
    const look = ctx.you.looker();
    for (const p of Object.values(ctx.m.update.pools)) {
      if (!p.blueprints.includes(uuid)) continue;
      for (const [id, chance] of p.jobs) {
        const m = missions.get(id);
        if (!m || m.off) continue;
        const key = jobKey(m, chance);
        const { can, miss } = look(m);
        const version = { uuid: id, of: p.blueprints.length, once: comesOnce(m), can, miss, illegal: !!m.illegal };
        const old = jobs.get(key);
        const again = (old?.again ?? 0) + !comesOnce(m);
        if (!old) jobs.set(key, { title: titleFor(m), from: m.faction ?? m.giver ?? null, chance, copies: 1, again, ...version });
        else Object.assign(old, { copies: old.copies + 1, again, ...(betterOf(version, old) < 0 && version) });
      }
    }
    return [...jobs.values()].sort(byReach);
  }
  /** The job to get a blueprint from: one the player can take and is allowed to, of these the nearest, then one that comes again, then the one with the best chance. Null when nobody knows a job for it. */
  function jobFor(uuid) {
    const { update, missions } = ctx.m;
    if (!update) return null;
    const looks = ctx.you.looked();
    const hours = ctx.next.hours();
    const legal = ctx.shop.legalOnly();
    const reach = (can) => (fine(can) ? 0 : CAN.indexOf(can));
    const far = (m) => { const { own, way } = hours(m); return own ? way?.minutes ?? 0 : (way?.jumps ?? R.LOST.jumps) * 1e4 + (way?.minutes ?? R.LOST.minutes); };
    const all = Object.values(update.pools).filter((p) => p.blueprints.includes(uuid)).flatMap((p) => p.jobs.map(([id, chance]) => ({ m: missions.get(id), chance, of: p.blueprints.length }))).filter(({ m }) => m && !m.off)
      .map((x) => ({ ...x, ...looks.get(x.m.uuid), far: far(x.m) }));
    const [best] = all.sort((a, b) => (legal && a.m.illegal) - (legal && b.m.illegal) || reach(a.can) - reach(b.can) || a.far - b.far || comesOnce(a.m) - comesOnce(b.m) || b.chance / b.of - a.chance / a.of);
    if (!best) return null;
    const { m, chance, of, can, miss } = best;
    const copies = all.filter((x) => jobKey(x.m, x.chance) === jobKey(m, chance));
    return { uuid: m.uuid, title: titleFor(m), from: m.faction ?? m.giver ?? null, kind: kindOf(m), chance, of, once: comesOnce(m), can, miss, illegal: !!m.illegal, copies: copies.length, again: copies.filter((x) => !comesOnce(x.m)).length };
  }
  ctx.craft = { sources, jobsOf, jobFor, whatOf };
  /** Taking something apart gives back half of what was measured in SCU, in 15 seconds. That is so for every blueprint the wiki lists. */
  const halfBack = (b) => ({ seconds: '15 seconds', share: 0.5, items: b.ingredients.filter((i) => i.scu > 0).map((i) => ({ name: i.name, scu: Math.round(i.scu * 500) / 1000 })) });

  /** Which material goes in which part, what its quality changes, what you get back, and who hands the blueprint out. */
  async function blueprintMore(uuid) {
    if (!ctx.m.catalog.blueprints.has(uuid)) return null;
    const { update } = ctx.m;
    const changed = update?.details.blueprints[uuid]; // new, or made of something else than the wiki says
    const got = changed ? { data: { ...changed, back: halfBack(ctx.m.catalog.blueprints.get(uuid)), missions: [] }, error: null }
      : await ctx.onDemand(`blueprint-${uuid}`, { maxAge: 90 * DAY, tag: ctx.wikiTag(), old: true }, async () => slimBlueprintDetail(await ctx.web.wikiDetail('blueprints', uuid)));
    const d = got.data ?? { parts: [], back: null, missions: [] };
    const parts = d.parts.map(realEffects);
    if (update) return { uuid, parts, back: d.back, missions: giversOf(uuid), error: got.error };
    // The wiki lists every copy of a job; our list keeps one, so fall back on the title.
    const look = ctx.you.looker();
    const missions = d.missions.map((m) => {
      const id = m.uuids.find((u) => ctx.m.missions.has(u)) ?? ctx.m.byTitle.get(m.title)?.uuid ?? null;
      const job = ctx.m.missions.get(id);
      const { can, miss } = job ? look(job) : { can: null, miss: null };
      return { title: m.title, from: job?.faction ?? job?.giver ?? null, chance: m.chance, of: null, once: !!job && comesOnce(job), copies: m.uuids.length, uuid: id, can, miss, illegal: !!job?.illegal };
    }).sort(byReach);
    return { uuid, parts, back: d.back, missions, error: got.error };
  }

  return { api: { blueprints, blueprint, blueprintMore } };
};
