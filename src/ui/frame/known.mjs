// What is known about the player, out of what the running game says, the settings and the notebook. No element and no call in here, so tests need no window.
// state everywhere: { game: game(), you: you(), settings, hold, bodies }.
import { howOld, short } from '../parts/say.mjs';

const spelled = (name) => String(name).replace(/([a-z])(\d)/g, '$1 $2'); // "Area18", as the game writes it while the list of places is not there
/** The ship that counts: the one they fly now, or one they picked to plan with, which stays until they fly another one. */
function ship({ game, you, settings: s }) {
  const now = game?.now?.ship; const flown = now?.pilot && now.name ? now : null; const mine = s?.shipId && you?.ship?.name ? { id: s.shipId, name: you.ship.name } : null;
  return flown && (flown.id == null || !mine || flown.id === mine.id) ? { own: flown, live: true } : { own: mine, live: false };
}
/**
 * In one form for every page (view.me) and for the line at the top. null means not known, never zero.
 * hold: the cargo space of the ship in the settings, ship(id).cargo. bodies: the names of planets and moons: whoever is there is only near something, as the game says it.
 * ship { id, name, scu: what the player counts with, hold: what fits in, and only if it takes modules: modules, module: the id of the one in it, null until somebody says it }, money, place { place, short, system, at: when the game said it, near }, crime, live: the game tells it now.
 */
export function known(state) {
  const { game = null, you = {}, settings: s = {}, hold = null, bodies = null } = state; const now = game?.now ?? null; const { own, live } = ship(state);
  const room = live ? own.cargo ?? null : hold; const said = now?.place ? now.place.at ?? now.place.name : s.at?.place; const place = said && spelled(said);
  return {
    ship: own && { id: own.id, name: own.name, scu: room > 0 && own.id === s.shipId && s.scu > 0 ? Math.min(s.scu, room) : room, hold: room, ...(you?.ship?.modules && you.ship.id === own.id && { modules: you.ship.modules, module: you.ship.module }) },
    money: now?.money ?? you?.money ?? null,
    place: place ? { place, short: short(place), system: (now?.place ?? s.at).system ?? null, ...(!now?.place && s.at.by === 'game' && { at: s.at.seen }), ...((now?.place ? now.place.around : bodies?.has(place)) && { near: true }) } : null,
    crime: now?.crime ?? you?.crime ?? null, live: !!now,
  };
}
/** Where a fact (ship, money, place, crime) comes from: live, or at when the game said it last, or neither: then the player said so. words: "The game says so, now.", "The game said so 10 h ago.", "You said so." */
export function source(fact, state) {
  const { game, you, settings: s } = state; const now = game?.now ?? null; const live = fact === 'ship' ? ship(state).live : now?.[fact] != null;
  const at = live ? null : (fact === 'place' ? s?.at?.by === 'game' && s.at.seen : you?.told?.[fact]) || null;
  return { live, at, words: live ? 'The game says so, now.' : at != null ? `The game said so ${howOld(at, 'ago')}.` : 'You said so.' };
}
/** The same as the line at the top says it: what me() takes. An age stands there only while the game tells nothing. none: they said that they have no ship yet. */
export function line(state, { none = false } = {}) {
  const k = known(state); const trip = state.game?.now?.trip; const more = (fact) => { const { at, words } = source(fact, state); return { ...(at != null && !k.live && { at }), hint: words }; };
  return {
    place: k.place && { short: k.place.short, near: !!k.place.near, ...more('place'), hint: `${k.place.place}. ${more('place').hint}`, ...(trip && { ...(trip.at ?? trip.to ? { to: short(trip.at ?? trip.to) } : { away: true }), arrives: trip.arrives ?? null, near: false, hint: `${trip.at ?? trip.to ?? 'On the way'}. The game says so, now.` }) },
    money: k.money == null ? null : { sum: k.money, ...more('money') },
    ship: k.ship ? { name: k.ship.name, scu: k.ship.hold, free: k.ship.scu < k.ship.hold ? k.ship.scu : null, ...(k.ship.modules && !k.ship.module && { asks: true }), ...more('ship') } : state.settings?.shipId ? { waits: true } : none ? { none: true } : null, // one is picked, and its name comes with the list of ships
    crime: k.crime == null ? null : { level: k.crime, ...more('crime') },
  };
}
