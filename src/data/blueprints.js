'use strict';
const { norm, isPlaceholder } = require('./text');
const { titleFor } = require('./missions');
const { R, sells } = require('./worth');

const percent = (multiplier) => Math.round((multiplier - 1) * 1000) / 10;
const idFrom = (url) => /([^/]+)\/?$/.exec(url ?? '')?.[1] ?? null;

/** One stat a part changes, as points on a line: [material quality, change in percent]. */
function slimEffect(m) {
  const points = m.value_segments?.length
    ? m.value_segments.flatMap((s) => [[s.quality_min, percent(s.modifier_at_start)], [s.quality_max, percent(s.modifier_at_end)]])
    : [[m.quality_range?.min ?? 0, percent(m.modifier_range?.at_min_quality ?? 1)], [m.quality_range?.max ?? 1000, percent(m.modifier_range?.at_max_quality ?? 1)]];
  return { label: m.label, better: m.better_when === 'lower' ? 'low' : 'high', points: points.sort((a, b) => a[0] - b[0]) };
}

// The game's own display turns these two round: 20% less of the number in its files stands there as 20% more handling.
const TURNED = /^recoil (?:handling|smoothness)$/i;
// Good material raises these: the temperature lies below zero, so more of it is colder.
const RAISED = /^min temp$|^min\. assist distance$/i;
function asInGame(e) {
  if (TURNED.test(e.label)) return { ...e, better: 'high', points: e.points.map(([quality, change]) => [quality, change ? -change : 0]) };
  return RAISED.test(e.label) ? { ...e, better: 'high' } : e;
}
/** Some parts name a number and leave it as it is at any quality. That is no effect. */
const realEffects = (part) => ({ ...part, effects: part.effects.filter((e) => e.points.some(([, change]) => change !== 0)).map(asInGame) });

/** The parts of a blueprint's own record: materials by part, what quality does, what taking it apart returns, who gives it. */
function slimBlueprintDetail(d) {
  const missions = new Map();
  for (const m of d.unlocking_missions ?? []) {
    if (isPlaceholder(m.title)) continue;
    const title = titleFor({ title: m.title, debug: m.debug_name });
    const chance = Math.round((m.chance ?? 0) * 100);
    const old = missions.get(`${title}|${chance}`);
    if (old) old.uuids.push(idFrom(m.web_url));
    else missions.set(`${title}|${chance}`, { uuids: [idFrom(m.web_url)], title, chance });
  }
  const returns = (d.dismantle_returns ?? []).filter((r) => r.name && r.quantity_scu > 0);
  return {
    parts: (d.requirement_groups ?? []).map((g) => ({
      name: g.name, count: g.required_count ?? 1,
      options: (g.children ?? []).map((c) => ({ name: c.name, uuid: c.uuid ?? null, scu: c.quantity_scu ?? null, count: c.quantity ?? null, minQuality: c.min_quality > 1 ? c.min_quality : null })), // 0 and 1 both mean any quality will do
      effects: (g.modifiers ?? []).map(slimEffect),
    })),
    back: d.dismantle?.efficiency ? { seconds: d.dismantle.time_label ?? null, share: d.dismantle.efficiency, items: returns.map((r) => ({ name: r.name, scu: r.quantity_scu })) } : null,
    missions: [...missions.values()].sort((a, b) => b.chance - a.chance || a.title.localeCompare(b.title)),
  };
}

/** Does a saved page hold such a record? With something else in it, it counts as missing. */
const isBlueprintPage = (page) => Array.isArray(page?.parts) && page.parts.every((p) => Array.isArray(p?.options) && Array.isArray(p.effects) && p.effects.every((e) => Array.isArray(e?.points)))
  && Array.isArray(page.missions) && page.missions.every((m) => Array.isArray(m?.uuids));

const add = (a, b) => (a == null && b == null ? null : Math.round(((a ?? 0) + (b ?? 0)) * 1000) / 1000);

/** For every material: what can be made with it. */
function buildUses(blueprints) {
  const uses = new Map(); // material key -> { name, list }
  for (const b of blueprints) {
    const need = new Map();
    for (const i of b.ingredients) {
      const key = norm(i.name);
      const old = need.get(key);
      need.set(key, { name: i.name, scu: add(old?.scu, i.scu), count: add(old?.count, i.count) });
    }
    for (const [key, n] of need) {
      const one = uses.get(key) ?? uses.set(key, { name: n.name, list: [] }).get(key);
      one.list.push({ uuid: b.uuid, name: b.name, type: b.type, entryId: b.entryId ?? null, scu: n.scu, count: n.count });
    }
  }
  for (const u of uses.values()) u.list.sort((a, b) => (b.scu ?? b.count ?? 0) - (a.scu ?? a.count ?? 0) || a.name.localeCompare(b.name));
  return uses;
}

// --- Make it or buy it ---
// `pick` is the one rule for shops (worth.js) with everything filled in, `entryOf` finds a material by its name, `stash` holds [{ entryId, amount }].

/** One material: at home, in a shop, or nowhere. What lies at home counts only when all of it is there, for the rest comes in a whole box anyway. */
function material({ name, scu = null, count = null }, { entryOf, pick, stash = [] }) {
  const e = entryOf(name);
  const what = { name, scu, count, entryId: e?.id ?? null };
  const need = scu ?? count;
  const mine = e ? stash.filter((s) => s.entryId === e.id).reduce((n, s) => n + s.amount, 0) : 0;
  if (need > 0 && mine >= need - 1e-9) return { own: what, cost: 0 };
  const offers = (e?.buy ?? []).filter((o) => !o.old);
  const offer = scu > 0 ? pick(offers, { scu }) : count > 0 && e?.kind === 'item' ? pick(offers, { count }) : null; // a price of cargo is for a SCU, and nobody sells a gem
  return offer ? { buy: { ...what, load: offer.load, cost: offer.cost, offer }, cost: offer.cost } : { missing: what, cost: Infinity };
}
/** All of them. Where a part takes one of several (`opts`: [{ part, names }]), only the cheapest is needed. */
function materials(ingredients, opts, how) {
  const rows = ingredients.map((i) => ({ name: i.name, ...material(i, how) }));
  const taken = opts.map((o) => ({ ...o, takes: rows.filter((r) => o.names.includes(r.name)).reduce((a, b) => (b.cost < a.cost ? b : a), rows.find((r) => r.name === o.names[0]) ?? {}).name ?? null }));
  const used = rows.filter((r) => taken.every((o) => !o.names.includes(r.name) || o.takes === r.name));
  const of = (key) => used.flatMap((r) => (r[key] ? [r[key]] : []));
  const buy = of('buy');
  const dates = buy.map((x) => x.offer.updatedAt).filter(Boolean);
  return { make: rows.length ? Math.round(buy.reduce((n, x) => n + x.cost, 0)) : null, missing: of('missing'), buy, own: of('own'), old: dates.length ? Math.min(...dates) : null, opts: taken };
}

/**
 * Is a part at least as good as another one, which means worse in nothing? Only the fuel of a quantum drive is left out. A mining module takes things that stand in none of its numbers,
 * so it is held against nothing else, and neither is a thing nobody has measured.
 */
function asGood(a, b) {
  const counts = b.type === 'MiningModifier' ? [] : b.stats.filter((m) => Number.isFinite(m.value) && m.better && !/fuel/i.test(m.label));
  return counts.length > 0 && counts.every((m) => { const own = a.stats.find((x) => x.key === m.key)?.value; return Number.isFinite(own) && (m.better === 'low' ? own <= m.value : own >= m.value); });
}

/**
 * Make it or buy it, the first that is true:
 *   now      the blueprint, the machine and everything it takes are there
 *   better   `better`, a part that My ship names for the same slot, is as good or better
 *   fitted   `fitted`: in every slot of the own ship that takes it there is one as good already, so neither making nor buying brings anything. A function is asked with `instead`
 *   buy      a shop has one that is as good, and making it saves less than the way is worth
 *   nojob    no job gives the blueprint, but a shop has one that is as good
 *   get      no job gives it, and no shop has one: how to get the thing itself is another question
 *   only     no shop has one, so making it is the way
 *   machine  making it saves something, but less than the fabricator costs
 *   make     every material is sold, or lies at home
 *   part     some are not
 * `thing` is what comes out of it, `others` the parts it can be held against, `given` whether a job hands the blueprint out, and `machine` what a fabricator costs: 0 when there is one, null when nobody knows.
 * `shop` is the cheapest that is as good, one in the star system `home` before all others, and `instead` names it when it is another part. `saves` needs a price for everything, `upTo` is what it can be at most when one is missing.
 */
function makeOrBuy({ ingredients }, { thing, others = [], owned = false, given = false, opts = [], machine = 0, better = null, fitted = false, home = null, ...how }) {
  const cost = materials(ingredients, opts, how);
  const inShop = (e) => { const o = e?.buy.length ? how.pick(e.buy) : null; return o && sells(o) ? o : null; };
  const itself = inShop(thing);
  const sooner = (a, b) => (a.system !== home) - (b.system !== home) || a.total - b.total;
  const [rival] = (thing ? others : []).filter((e) => e.id !== thing.id && asGood(e, thing)).map((e) => ({ id: e.id, name: e.name, offer: inShop(e) })).filter((x) => x.offer).sort((a, b) => sooner(a.offer, b.offer));
  const instead = rival && !(itself && sooner(itself, rival.offer) <= 0) ? { id: rival.id, name: rival.name } : null;
  const shop = instead ? rival.offer : itself;
  const all = cost.make != null && !cost.missing.length;
  const less = shop && cost.make != null ? shop.price - cost.make : null;
  const pays = (sum) => less != null && less - sum >= R.LITTLE;
  const answer = owned && all && !cost.buy.length && machine === 0 ? 'now' : better ? 'better' : (typeof fitted === 'function' ? fitted(instead) : fitted) ? 'fitted' : shop && !pays(0) ? 'buy' : !owned && !given ? (shop ? 'nojob' : 'get') : !shop ? 'only' : !pays(machine ?? Infinity) ? 'machine' : all ? 'make' : 'part';
  return { answer, ...cost, shop, instead, itself, better, machine, saves: all ? less : null, upTo: all ? null : less };
}

// --- How to get a thing ---
const REWARD = 'Reward from jobs';
/** What a creature drops, as far as our own guides say it: no list of the game does. */
const DROPS = new Map([['Tundra Kopion Horn', 'Tundra Kopions on microTech drop it']]);
const droppedBy = (name) => DROPS.get(name) ?? null;
/**
 * The first that is true: a shop has it, had it, lists it without a price, or had it long ago; Wikelo always gives it; a job gives it; it turns up somewhere; a job gives its blueprint; one digs it up; a creature drops it; it is a random prize of Wikelo; nobody knows.
 * `loot` is what the game files say about it, `trade` whether Wikelo gives it every time and `prize` whether he does by chance, `job` whether some job hands its blueprint out, `mined` whether it is an ore and `dropped` whether a creature has it.
 */
function howToGet({ buy, cstoneSold, lootable }, { loot = [], trade = false, job = false, prize = false, mined = false, dropped = false } = {}) {
  const fresh = buy.filter((o) => !o.old);
  if (fresh.length) return fresh.some(sells) ? 'buy' : 'soldout';
  if (buy.length) return 'old';
  if (cstoneSold) return 'listed';
  if (trade || (lootable && loot.some((l) => l.how === REWARD && /^Wikelo/.test(l.where)))) return 'trade';
  if (lootable) return loot[0]?.how === REWARD ? 'job' : 'find';
  return job ? 'make' : mined ? 'mine' : dropped ? 'hunt' : prize ? 'chance' : 'nobody';
}

module.exports = { slimBlueprintDetail, isBlueprintPage, realEffects, buildUses, asGood, makeOrBuy, howToGet, droppedBy, REWARD };
