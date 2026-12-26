'use strict';
// What the game calls ships, places and jobs, looked up in the helper's own data. Where that isn't certain the answer is null: a wrong hit is worse than none.
const { norm } = require('../data/text');
const { keyOf } = require('../data/travel');

const tidy = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const systemKey = (name) => norm(name).replace(/ (?:star )?system$/, '');
const idKey = (id) => tidy(id).toLowerCase().replace(/[{}-]/g, '');
/** key -> everything that has it, in the order of the list. A name in other letters has no key, so nobody finds it. */
function index(list, key) { const all = Map.groupBy(list, key); all.delete(''); return all; }
const only = (list = []) => (list.length === 1 ? list[0] : null);
const inSystem = (system, name) => `${system}|${name}`; // two star systems can have a place of the same name

/** Of the places with one name the one with the same surroundings. Where one side doesn't say what those are, it has to be the only one. */
function pick(places, on) {
  const sure = places.find((p) => p.body) ?? places.find((p) => p.on === on);
  const open = places.filter((p) => !p.on || !on);
  return sure ?? (open.length && open.every((p) => p.on === open[0].on) ? open[0] : null);
}
/** The star system of a place that comes without one. Only for one that trades: other names can be in a system where the helper doesn't have them. */
const homeOf = (places = []) => (places.some((p) => p.start) ? only([...new Set(places.map((p) => p.system))]) : null);

/** The lists of the helper, ready to be asked. */
function read({ catalog, places, spots, raw, missions }) {
  const bodies = (raw.gameMap?.places ?? []).filter((p) => p.body).map((p) => ({ system: p.system, key: keyOf(p.name) }));
  const isBody = (p) => bodies.some((b) => b.system === p.system && b.key === p.key);
  // Where something is traded, under the names that `starts` gives. CStone's shops don't count: they come one item at a time, and that site may call a place something else.
  const trades = (offers) => offers.filter((o) => !o.old && o.source !== 'CStone');
  const starts = new Map();
  const add = (start) => { const id = inSystem(start.system, start.start); if (!starts.has(id)) starts.set(id, start); };
  for (const { place, system } of trades(catalog.list.flatMap((e) => [...e.buy, ...e.sell]))) {
    const [spot, on = ''] = place.split(', ').map(keyOf);
    const outer = place.split(', ').at(-1);
    add({ start: place, system, key: spot, on, around: isBody({ system, key: spot }) }); // some terminals are only known to be somewhere on a moon
    add({ start: outer, system, key: keyOf(outer), body: true, around: true });
  }
  const pages = [...places, ...spots].map((p) => ({ page: p.id, system: p.system, key: keyOf(p.name), on: keyOf(p.around.split(', ')[0]) }));
  const known = [...starts.values(), ...pages, ...bodies];
  const jobs = [...missions.values()];
  return {
    known: index(known, (p) => p.key), systems: new Map(known.map((p) => [systemKey(p.system), p.system]).filter(([key]) => key)),
    buyers: new Set(trades(catalog.list.flatMap((e) => e.sell)).map((o) => inSystem(o.system, o.place))),
    ships: index(catalog.list.filter((e) => e.ship), (e) => e.ship.slug),
    ids: index(jobs, (m) => idKey(m.uuid)), debugs: index(jobs, (m) => tidy(m.debug).toLowerCase()),
    titles: index(jobs.filter((m) => !m.older && !m.off), (m) => norm(m.title)), // nobody tracks a job that the game doesn't hand out any more
  };
}

function createNames(ctx) {
  let made = { of: null };
  /** Gone through once for each set of data. A new one takes the place of `ctx.m`. */
  const data = () => (made.of === ctx.m ? made : (made = { of: ctx.m, ...read(ctx.m) }));

  const isSystem = (name) => data().systems.has(systemKey(name));

  /** The entry of the catalog. The class of a ship is the same in every language of the game, so it goes first. */
  const shipOf = (ship) => data().ships.get(tidy(ship?.model).toLowerCase().replaceAll('_', '-'))?.[0] ?? ctx.m.catalog.find('ship', tidy(ship?.name));

  /** `path` is what the game gives, the star system first. The place a ship travels to comes alone. */
  function placeOf(path) {
    const steps = (path ?? []).map((p) => tidy(p?.name)).filter(Boolean);
    if (!steps.length) return null;
    const { known, systems, buyers } = data();
    const named = systems.get(systemKey(steps[0]));
    const system = named ?? homeOf(known.get(keyOf(steps[0])));
    const inside = named ? steps.slice(1) : steps;
    let [at, page] = [null, null];
    for (let i = inside.length - 1; i >= 0 && system; i--) { // from where the player is outwards, until something is known
      const same = (known.get(keyOf(inside[i])) ?? []).filter((p) => p.system === system);
      const on = i ? keyOf(inside[i - 1]) : '';
      at ??= pick(same.filter((p) => p.start), on);
      page ??= pick(same.filter((p) => p.page), on);
    }
    return {
      name: steps.at(-1), path: [...(named ? [named] : []), ...inside].reverse().join(', '), system,
      at: at?.start ?? null, around: !!at?.around, id: page?.page ?? null, sells: !!at && !at.around && buyers.has(inSystem(system, at.start)),
    };
  }

  /** The job of the helper. By its title only when nobody else could be meant. */
  function jobOf(job) {
    const { ids, debugs, titles } = data();
    const [who, named] = [norm(job?.from), titles.get(norm(job?.title)) ?? []];
    const theirs = who ? named.filter((m) => norm(m.giver) === who || norm(m.faction) === who) : named;
    return ids.get(idKey(job?.id))?.[0] ?? only(debugs.get(tidy(job?.id).toLowerCase())) ?? only(theirs);
  }

  return { isSystem, shipOf, placeOf, jobOf };
}

module.exports = { createNames };
