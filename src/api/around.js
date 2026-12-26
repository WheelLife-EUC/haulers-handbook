'use strict';
// Which place has what is needed, nearest first, and the points of a drawn star map.
const { inFull, planetsOf, SERVICES } = require('../data/places');
const { createMap, keyOf } = require('../data/travel');
const { options } = require('./shape');

module.exports = (ctx) => {
  let made = { of: null };
  /** What comes out of the lists alone, once for each copy of them. */
  function data() {
    if (made.of === ctx.m) return made;
    const { places, raw } = ctx.m;
    const bodies = (raw.gameMap?.places ?? []).filter((p) => p.body);
    return (made = { of: ctx.m, orbit: planetsOf(places, bodies), bodies, map: raw.gameMap ? createMap(raw.gameMap, places) : null, systems: [...new Set(bodies.map((b) => b.system))], drawn: new Map() });
  }

  /** The planet and the moon that a place stands on or flies around: { planet, moon }, null where there is none. */
  ctx.orbit = (p) => data().orbit(p);
  /** The planet of a place as ctx.shop.from() names it. It may be one that only the star map has, or no more than a moon. */
  function planetAt(at) {
    const known = ctx.m.places.find((p) => p.id === at.placeId);
    return data().orbit(known ?? { system: at.system, around: at.around ? at.place : at.place.split(', ').slice(1).join(', ') }).planet;
  }

  /**
   * The places that have a service, or all services of a list, the nearest first: { rows: [{ id, name, short, kind, type, system, around, planet, moon, services, flight, near, hot, safe, tight }], ask, from }. The place itself is left out.
   * `near`: it is on or around the same planet. Where the map doesn't have such a place, `flight` is null and the page says "same planet". One elsewhere without a flight is left out.
   * From where no way at all is known, as from a belt that has no position, none is left out: those of the own star system come first, with `flight` null and not `near`, and the page says "the way is not known".
   * Without a service it is every place, the own one first and those without a known way last, and `nearest` has for each service the row that comes first when it is asked for alone, or null: { refinery: row, … }.
   * `ask` is 'place' while nobody said where the player is. `safe` is true or null: nobody reports that a place is not. `tight`: all pads reported there are too small for the ship. Those stand last when a service is asked for.
   */
  function nearestWith(service, o) {
    const { from, legalOnly, shipId = ctx.settings.get().shipId, limit = Infinity } = options(o);
    const wanted = service == null ? [] : [service].flat();
    const every = !wanted.length;
    const at = ctx.shop.from(from);
    if (!at) return { rows: [], ...(every && { nearest: {} }), ask: 'place', from: null };
    const { orbit } = data();
    const [planet, legal] = [planetAt(at), ctx.shop.legalOnly(legalOnly)];
    const fits = (p, services) => p.id !== at.placeId && services.every((s) => p.services.includes(s)) && !(legal && p.services.includes('stolen'));
    const all = ctx.m.places.map((p) => {
      const there = { place: inFull(p), system: p.system, placeId: p.id };
      const flight = ctx.shop.flight(there, { from: at, shipId });
      const near = !!planet && p.system === at.system && orbit(p).planet === planet;
      return { id: p.id, name: p.name, short: ctx.shop.short(p.name), kind: p.kind, type: p.type, system: p.system, around: p.around, ...orbit(p), services: [...p.services], flight, near, hot: ctx.shop.hot(there), safe: p.armistice || null, tight: !ctx.shop.lands(there, shipId) };
    });
    const lost = !all.some((r) => r.flight && !r.flight.here);
    const unknown = ({ near }) => (near ? 0 : Infinity);
    const [jumps, seconds, own] = [(r) => r.flight?.jumps ?? unknown(r), (r) => (r.flight?.here ? -1 : r.flight?.seconds ?? unknown(r)), (r) => r.system === at.system];
    // By the time alone, and what is at the same planet without one counts as there. The planet itself is no order: some of its stations are on the far side of the star
    all.sort((a, b) => jumps(a) - jumps(b) || seconds(a) - seconds(b) || b.near - a.near || own(b) - own(a) || a.name.localeCompare(b.name));
    const answers = (services) => all.filter((r) => (r.flight || r.near || lost) && fits(r, services)).sort((a, b) => a.tight - b.tight); // as with shops: where the ship finds no pad only when there is no other
    if (!every) return { rows: answers(wanted).slice(0, limit), ask: null, from: at };
    return { rows: all.slice(0, limit), nearest: Object.fromEntries(SERVICES.map(({ key }) => [key, answers([key])[0] ?? null])), ask: null, from: at };
  }

  /** The gates of a system that lead somewhere: they can be left on the other side. */
  function gatesOf(system) {
    const { map, systems } = data();
    const gate = (from, to) => map.place(`${to} Gateway`, from);
    return systems.flatMap((to) => {
      const here = to !== system && gate(system, to) && gate(to, system) ? gate(system, to) : null;
      return here ? [{ to, name: here.name, id: ctx.m.places.find((p) => p.system === system && keyOf(p.name) === keyOf(here.name))?.id ?? null, x: here.x, y: here.y }] : [];
    });
  }
  function draw(system) {
    const { orbit, bodies, map } = data();
    const spot = ({ name, x, y, z }) => ({ name, x, y, z });
    const of = (body) => bodies.filter((b) => b.system === system && b.body === body).sort((a, b) => a.name.localeCompare(b.name));
    const [star = null] = of('Star');
    const planets = of('Planet');
    const [points, missing] = [[], []];
    for (const p of ctx.m.places) {
      if (p.system !== system) continue;
      const at = map?.place(inFull(p), system);
      const { planet, moon } = orbit(p);
      if (!at) { missing.push({ id: p.id, name: p.name, kind: p.kind, around: p.around }); continue; }
      const known = planets.some((b) => b.name === planet);
      points.push({
        id: p.id, name: p.name, short: ctx.shop.short(p.name).replace(` (${system})`, ''), kind: p.kind, x: at.x, y: at.y, z: at.z, near: at.near, planet: known ? planet : null, moon: known ? moon : null,
        where: !known ? null : moon ? 'moon' : p.kind === 'Station' || p.floats ? 'orbit' : 'ground', services: [...p.services],
      });
    }
    const moons = of('Moon').map((b) => ({ name: b.name, planet: orbit({ system, around: b.name }).planet }));
    return { system, star: star && spot(star), planets: planets.map((b) => ({ ...spot(b), moons: moons.filter((m) => m.planet === b.name).map((m) => m.name) })), points, gates: map ? gatesOf(system) : [], missing };
  }
  /**
   * One star system to draw, in million km, seen from above by x and y: { system, star, planets: [{ name, x, y, z, moons }], points, gates: [{ to, name, id, x, y }], missing, here }.
   * points: [{ id, name, short, kind, x, y, z, near, planet, moon, where, services }]. `near` names the moon or planet whose point stands in for the place, `where` is 'orbit', 'ground' or 'moon', null for one between the planets.
   * `missing` are the places the map doesn't have, `here` is the player in this system. Without a name the system they are in.
   */
  function starMap(name) {
    const at = ctx.shop.from();
    const system = typeof name === 'string' && name ? name : at?.system ?? ctx.shop.home();
    const { map, drawn } = data();
    if (!drawn.has(system)) drawn.set(system, draw(system));
    const spot = (at?.system === system && map?.place(at.place, system)) || null;
    return { ...drawn.get(system), here: spot && { name: spot.name, x: spot.x, y: spot.y, planet: planetAt(at) } };
  }

  return { api: { nearestWith, starMap }, hover: {} };
};
