'use strict';
// What a job brings in an hour, with the way to its start counted in, and whether a ship can do it. One rule for every list of jobs, for the page of a job and for Home.
// Nothing is guessed: where nobody knows the start, no flight is counted, and the page says so.
const { nameOf, earnings } = require('./missions');
const { boxOf: boxIn } = require('./steps');
const { spotOf, kitOf } = require('./eligible');
const { R } = require('./worth');

const STARS = new Set(['Stanton', 'Pyro', 'Nyx']);
const HUBS = 'Nyx I'; // where the Guild Halls and the notice boards are. The map has one spot for all hubs there

/** The largest box the briefing names, in SCU. Null if it names none. */
const boxOf = (m) => boxIn(m.description);

const said = (m) => (m.board ? [HUBS] : spotOf(m) ? [spotOf(m).at] : m.places ?? []);
/** The places where a job can start. None if only its star system is known. */
const startsOf = (m) => said(m).filter((name) => !STARS.has(name));

const minutes = (seconds) => (seconds ? Math.max(1, Math.round(seconds / 60)) : 0);
const closest = (a, b) => (a.flight.jumps ?? 0) - (b.flight.jumps ?? 0) || a.flight.seconds - b.flight.seconds;
/**
 * The way to the start of a job: `{ start, own, way: { to, system, minutes, jumps } | null, count }`. `start` is 'place' when it is known, 'gate' when only another star system is (then the way ends at the gate on this side), and 'unknown' in the own one.
 * `home` is the star system the player is in, and `flight` gives { seconds, jumps } from there to { place, system }, or null. Without `flight` nobody knows where they are.
 * `count` are the minutes that go into the hour, and with `guessed` a rough number stands for a flight nobody knows. The jump tunnel has none, nobody measured it.
 */
function wayOf(m, { home, flight = null }) {
  const own = !m.systems.length || m.systems.includes(home);
  const starts = said(m).includes(home) ? [] : startsOf(m);
  const known = !flight ? [] : starts.flatMap((to) => m.systems.map((system) => ({ to, system, flight: flight({ place: to, system }) }))).filter((x) => x.flight?.seconds != null).sort(closest);
  if (known.length) {
    const [{ to, system, flight: f }] = known;
    return { start: 'place', own: !f.jumps, way: { to, system, minutes: f.here ? 0 : minutes(f.seconds), jumps: f.jumps ?? 0 }, count: f.seconds / 60 };
  }
  const named = starts.length ? { to: starts[0], system: m.systems.length === 1 ? m.systems[0] : null, minutes: null, jumps: own || !flight ? null : 1 } : null; // a name the map doesn't have
  if (own || !flight) return { start: named ? 'place' : 'unknown', own, way: named, count: own ? 0 : R.LOST.minutes, guessed: !own };
  const [gate] = m.systems.map((system) => ({ system, flight: flight({ place: `${system} Gateway`, system: home }) })).filter((x) => x.flight?.seconds != null).sort(closest);
  const system = gate?.system ?? m.systems[0];
  return { start: named ? 'place' : 'gate', own, way: named ?? { to: `${system} Gateway (${home})`, system: home, minutes: gate ? minutes(gate.flight.seconds) : null, jumps: 1 }, count: gate ? gate.flight.seconds / 60 : R.LOST.minutes, guessed: !gate };
}
/** What a job brings in an hour, and its way. `rank` is what it is ordered by: one in another star system has to bring clearly more. */
function hourOf(m, where) {
  const { count, guessed = false, ...way } = wayOf(m, where);
  const { net } = earnings(m);
  const hour = net > 0 && m.minutes > 0 ? (net / (m.minutes + count)) * 60 : null;
  return { perHour: hour && Math.round(hour), rank: hour && hour / (way.own ? 1 : R.CLEARLY), counted: hour && Math.round(count), guessed: !!hour && guessed, ...way };
}

/**
 * Can this ship do the job? `why` says what it needs instead. `unknown`: nobody wrote down how large a box the ship takes, so nobody can tell. `unknownKit` is what it needs when nobody knows whether this ship can do that.
 * `ship` is { cargo, box, ore, salvage, refuel }, or null as long as the player didn't tell it. Then whatever hangs on a ship is out. One that the game names and no list has is only { name, cargo: null }.
 */
function fitOf(m, ship) {
  const box = boxOf(m);
  const kit = kitOf(m);
  const most = ship && (ship.cargo > 0 ? ship.box ?? null : ship.cargo == null ? null : 0);
  const unknownKit = ship && kit?.has && ship[kit.has] == null ? kit.text : null;
  if (box && (!ship || box > (most ?? ship.cargo ?? Infinity))) return { box, why: `needs a ship for ${box} SCU boxes`, unknown: false, unknownKit };
  if (kit && (!ship || (kit.has && !unknownKit && !ship[kit.has]))) return { box, why: `needs ${kit.text[0].toLowerCase()}${kit.text.slice(1)}`, unknown: false, unknownKit };
  return { box, why: null, unknown: !!box && most === null, unknownKit };
}

module.exports = { nameOf, boxOf, startsOf, wayOf, hourOf, fitOf };
