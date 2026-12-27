'use strict';
const path = require('node:path');
const { createStore } = require('../data/store');
const { searchPlaces, inFull, createFinder, shopName, shopsOf, stepAt, SERVICES, ONLY_MAP } = require('../data/places');
const { createSpell } = require('../data/spell');
const { BUILT_IN } = require('../data/goals-builtin');
const { norm } = require('../data/text');
const { question } = require('../data/search');
const { GUIDES, guideUrl, pieces, CREDIT, LICENCE } = require('../data/guides');
const { reason } = require('../data/sources');
const { planOf } = require('../data/inside');
const { row, options, DAY, canBuy, canSell } = require('./shape');

const STATUS_FRESH = 2 * 60000;

module.exports = (ctx) => {
  function places(o) {
    const { q = '', system = '', kind = '', services = [], limit = 80 } = options(o);
    const want = { system: system || null, kind: kind || null, services: Array.isArray(services) ? services : [], limit: Infinity };
    const typed = norm(question(q));
    const [listed, onMap] = [searchPlaces(ctx.m.places, q, want), typed || kind === ONLY_MAP ? searchPlaces(ctx.m.spots, q, want) : []];
    const right = [listed, onMap].filter((list) => list.length && !list[0].near);
    const fits = (p) => { const name = norm(p.name); return name === typed ? 2 : name.startsWith(typed) ? 1 : 0; };
    const hits = (right.length ? right : [listed, onMap]).flat(); // a name as it was typed goes before every guess
    if (listed.length && onMap.length) hits.sort((a, b) => fits(b) - fits(a));
    return { rows: hits.slice(0, limit).map((p) => ({ ...p, short: ctx.shop.short(p.name), ...ctx.orbit(p) })), total: hits.length, services: SERVICES, more: ctx.m.spots.length };
  }
  /** The built-in goals that lead to a place: a step opens it, or names it. */
  function goalsAt(p) {
    const name = norm(p.name);
    const opens = (s) => s.go?.screen === 'places' && !!s.go.q && searchPlaces([p], s.go.q).some((x) => !x.near);
    const says = (g) => name.length > 4 && ` ${norm([g.where, ...g.steps.map((s) => s.text)].join(' '))} `.includes(` ${name} `);
    return BUILT_IN.filter((g) => g.steps.some(opens) || says(g)).map((g) => ({ id: g.id, title: g.title }));
  }
  /** Tells which offers are made at a place. Two of the lists have some places, one of them without the planet: what is sold there belongs to both. Another place of the same name is on another moon. */
  function offersAt(p) {
    const moon = (x) => x.around.split(', ')[0];
    const ids = new Set(ctx.m.places.filter((x) => x.name === p.name && x.system === p.system && moon(x) === moon(p)).map((x) => x.id));
    return (o) => (o.placeId ? ids.has(o.placeId) : o.system === p.system && (o.place === p.name || o.place.startsWith(`${p.name}, `)));
  }
  let made = { of: null };
  /** What comes out of the lists alone, once for each copy of them. */
  const known = () => (made.of === ctx.m ? made : (made = { of: ctx.m, spell: createSpell(ctx.m.places), find: createFinder(ctx.m.places, ctx.m.spots) }));
  /** Does the player stand at this place? The game says it by its id, they themselves told a name. */
  function standsAt(p, seen) {
    if (seen) return seen.id === p.id;
    const at = ctx.shop.from();
    return !!at && !at.around && known().find(at)?.id === p.id;
  }
  /**
   * One place, by its id, by any name it goes by, or as { place, system }: what it takes off your hands, and what is worth picking up. `safe` and `watched` are true or null: that nobody said so doesn't mean the opposite. `best` is where a cargo from here is sold best,
   * the way and the size of the pads counted in, and `step` what the job on hand wants here. `planet` and `moon` are what it stands on or flies around, `tight`: all pads reported there are too small for the ship, `here`: the player is there.
   * With `guided: true` a cargo is sold in the star system of the place or not at all, and `guided` in the answer names that system where another one would have paid better.
   */
  function place(asked, o) {
    const p = known().find(asked, ctx.shop.from()?.system ?? ctx.shop.home());
    if (!p) return null;
    const here = offersAt(p);
    const from = { place: inFull(p), system: p.system, placeId: p.id };
    const { now } = ctx.api.game();
    const only = options(o).guided === true ? p.system : null;
    let guided = null;
    const lists = { cargoSell: [], cargoBuy: [], gearSell: [], gearBuy: [] };
    const counters = new Map();
    const counter = (o) => { const key = `${o.source}|${o.shop}`; return counters.get(key) ?? counters.set(key, shopName(o, p)).get(key); };
    const one = (list, counts) => list.find((o) => here(o) && counts(o)) ?? list.find(here); // of several counters one that has some, or takes some
    for (const e of ctx.m.catalog.list) {
      const cargo = e.kind === 'commodity';
      const at = (offer) => ({ ...row(e), offer, ...(!cargo && { shop: counter(offer) }) });
      const [sell, buy] = [one(e.sell, canSell), one(e.buy, canBuy)];
      if (sell) (cargo ? lists.cargoSell : lists.gearSell).push(at(sell));
      if (!buy) continue;
      const sold = cargo && { ...e, sell: e.sell.filter((x) => !here(x)) };
      const bestIn = (system) => (sold ? ctx.shop.best(sold, { from, only: system })?.offer ?? null : null);
      const best = bestIn(only);
      if (only && !guided && bestIn(null)?.system !== best?.system) guided = only;
      (cargo ? lists.cargoBuy : lists.gearBuy).push({ ...at(buy), best, profit: best && canBuy(buy) && best.price > buy.price ? best.price - buy.price : null });
    }
    const name = (a, b) => a.name.localeCompare(b.name);
    lists.cargoSell.sort((a, b) => b.offer.price - a.offer.price || name(a, b));
    lists.cargoBuy.sort((a, b) => (b.profit ?? -1) - (a.profit ?? -1) || name(a, b));
    lists.gearSell.sort((a, b) => b.offer.price - a.offer.price || name(a, b));
    lists.gearBuy.sort(name);
    return {
      ...p, short: ctx.shop.short(p.name), ...ctx.orbit(p), here: standsAt(p, now?.place), safe: p.armistice || null, watched: p.monitored || null, hot: ctx.shop.hot(from), tight: !ctx.shop.lands(from),
      ...lists, guided, gearShops: shopsOf(lists), step: stepAt(p, now?.job, { spell: known().spell, system: now?.place?.system }), goals: goalsAt(p),
    };
  }
  /** The way on foot to where the job on hand wants its goods, `todo` as first() has it: { place, name, how, plan }. Null where nobody described it. */
  function footOf(todo) {
    const { place = null, unit = null } = options(todo);
    const walk = ctx.shop.foot({ place, unit });
    return walk && { place, name: walk.name, how: walk.how, plan: planOf(place) };
  }
  /** Each pair of linked systems once. */
  function jumps() {
    const seen = new Set();
    return (ctx.m.raw.uexJumpPoints ?? []).flatMap((j) => {
      const pair = [j.star_system_origin_name, j.star_system_destination_name];
      const key = [...pair].sort().join('|');
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ from: pair[0], to: pair[1], fromGate: j.orbit_origin_name, toGate: j.orbit_destination_name }];
    });
  }

  /** The wiki's guides. `saved`: it was opened before, so it can be read without the wiki. */
  function guides() {
    const saved = new Set(createStore(path.join(ctx.dir, 'details')).names('guide-'));
    return GUIDES.map((g) => ({ ...g, saved: saved.has(`guide-${g.title}`.replace(/[^\w.-]+/g, '_')) }));
  }
  /** The guide they read last, and how far they came: { title, name, heading, piece, at, saved }. Null when there is none. */
  function reading() {
    const was = ctx.book.get().reading;
    const g = was && guides().find((x) => x.title === was.title);
    return g ? { title: g.title, name: g.name, heading: was.heading, piece: was.piece, at: was.at, saved: g.saved } : null;
  }
  /** Notes where they are in a guide: { title, heading, piece }, null forgets it. No event: the page that turns the pages is the only one that shows it, and would be drawn anew each time. */
  function setReading(r) {
    const { title, heading, piece } = options(r);
    if (r === null) ctx.book.setReading(null);
    else if (GUIDES.some((g) => g.title === title)) ctx.book.setReading({ title, heading: typeof heading === 'string' ? heading : null, piece: Number.isInteger(piece) && piece > 0 ? piece : 0, at: ctx.now() });
    return reading();
  }
  async function guide(title) {
    if (!GUIDES.some((g) => g.title === title)) return null; // only the pages on the list
    const got = await ctx.onDemand(`guide-${title}`, { maxAge: 7 * DAY, tag: 'layout 3' }, () => ctx.web.fetchGuide(title));
    return got.data ? { ...got.data, parts: pieces(got.data.sections), credit: CREDIT, licence: LICENCE, savedAt: got.savedAt, error: got.error } : { title, url: guideUrl(title), sections: [], parts: [], error: got.error };
  }

  let status = null;
  let asking = null;
  async function askStatus() {
    try { status = { ...(await ctx.web.fetchStatus()), at: ctx.now(), error: null }; } catch (err) { status = { ok: null, summary: 'unknown', systems: [], at: ctx.now(), error: reason(err) }; }
    asking = null;
    return status;
  }
  /** RSI's own status page. Asked at most every two minutes. */
  async function serverStatus() {
    const age = status ? ctx.now() - status.at : -1; // below zero after the clock of this PC was wrong
    return age >= 0 && age < STATUS_FRESH ? status : (asking ??= askStatus());
  }

  ctx.serversSeen = () => status?.at ?? null; // when that was asked last, without asking again

  return { api: { places, place, footOf, jumps, guides, guide, reading, setReading, serverStatus } };
};
