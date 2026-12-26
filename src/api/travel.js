'use strict';
// Flights between two places.
const { createMap } = require('../data/travel');

module.exports = (ctx) => {
  let made = null;
  /** The map, made once for each copy of the data. There is none before the first one is in. */
  function map() {
    const data = ctx.m.raw.gameMap;
    if (!data) return null;
    if (made?.of !== ctx.m) {
      const m = createMap(data, ctx.m.places);
      made = { of: ctx.m, ...m, usual: m.typical(ctx.m.catalog.list.filter((e) => e.kind === 'ship' && e.cargo > 0).map((e) => e.ship)), trips: new Map() };
    }
    return made;
  }
  const chosen = () => ctx.settings.get().shipId;
  /** The ship that flights are counted with: the chosen one, or where that has no known drive one with the drive that most cargo ships have. */
  function flying(shipId) {
    const e = ctx.m.catalog.byId.get(shipId);
    const own = !!map()?.driveOf(e?.ship);
    return { ship: own ? e.ship : map()?.usual, own, name: e?.name ?? null };
  }
  /** The quantum drive behind the flight times, its speed in km/s, and whether it is the chosen ship's own. */
  function pace(shipId = chosen()) {
    const { ship, own, name } = flying(shipId);
    const drive = map()?.driveOf(ship);
    return drive ? { drive: drive.name, kms: Math.round(drive.speed / 1000), own, ship: name } : null;
  }
  /** From one place to another, each as text or as an offer has it: { place, system }. Without a ship id it takes the ship picked in the settings. */
  function flight(from, to, shipId = chosen()) {
    const m = map();
    if (!m) return null;
    const key = JSON.stringify([shipId, ...[from, to].map((p) => (p && typeof p === 'object' ? [p.place, p.system] : p))]);
    if (!m.trips.has(key)) {
      const got = m.flight(from, to, flying(shipId).ship);
      m.trips.set(key, got && { ...got, kms: pace(shipId)?.kms ?? null, own: flying(shipId).own });
    }
    return m.trips.get(key);
  }
  /** Whether the map of the game has this place. */
  const knows = ({ place, system }) => !!map()?.place(place, system);
  ctx.travel = { flight, pace, knows };

  return { api: { flight } };
};
