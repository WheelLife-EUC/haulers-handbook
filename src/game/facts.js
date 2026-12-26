'use strict';
// What the frames of the game mean. About 20 of them come in a second, and what stands in one may not have arrived yet or be gone a moment later.
// So most of it counts only once it has stayed the same for a while: a wrong fact is worse than none.
const { isDeepStrictEqual } = require('node:util');

const SEC = 1000;
const MIN = 60 * SEC;
const STAYS = 2 * SEC;
const BLINK = SEC / 2; // no hand lets go of the controls and takes them again in this time, so the frames in between only lacked something
const NO_MONEY = 30 * SEC; // an amount that is still on its way looks like 0
const NO_CRIME = 5 * SEC;
const NO_LEVEL = 5 * SEC; // of fuel, food or water
const FLIES = 5 * SEC; // a take-off, a jump and a landing have to last this long
const WALKS = 10 * SEC;
const LASTS = { down: 10 * MIN, dead: 60 * MIN };
const LEAP = 60 * MIN; // no two frames are that far apart: the clock was put right, or the computer slept
const STEPS = 20; // of a gauge, five percent each
const GIVE = 0.01;
const JOBS = 100; // whose details are remembered

const NOTHING = { where: '', money: null, crime: null, law: null, place: null, ship: null, trip: null, job: null, food: null, water: null, signs: [] };

/** The steps to where the player is, the star system first. None when the game doesn't know it either. */
const pathOf = (actor) => { const path = actor?.place?.path ?? []; return path.some((p) => p.name) ? path : []; };
/** A time that is reckoned anew in every frame. It moves only when it is off by more than `by`, and then to a full `to`. */
const settle = (old, fresh, by, to) => (fresh !== null && old != null && Math.abs(fresh - old) <= by ? old : fresh && Math.round(fresh / to) * to);

/** `isSystem(name)` tells whether that is a star system. Times are in ms of `now()`. */
function createFacts({ now, isSystem }) {
  let facts = NOTHING;
  let happened = []; // the last time the player went down and the last time they died
  let said = get(); // when somebody was last told that there is something new
  const known = new Map(); // revision -> details of a job, which come only once
  let last = { sequence: 0, events: [], at: null }; // the frame before
  let time = 0; // goes on with the clock, but doesn't jump with it

  // What belongs to the time in the universe
  const seen = new Map(); // what -> { value, since }
  const told = new Set(); // the revisions whose details came in this time
  let tracked = null; // the details that are shown
  let home = null; // the star system they were in last, also when the game doesn't know the place any more
  let ride = null; // the vehicle the player sits in
  let flight = {}; // { ship, stood, up, left, air }: has it stood on the ground, has it taken off since, did they get up, and was it in the air when they last had the controls
  let lay = false; // has the game said since they went down that they neither walk nor sit

  function get() { return { ...facts, happened: happened.filter((h) => now() - h.at < LASTS[h.what]).sort((a, b) => b.at - a.at)[0] ?? null }; }
  function news() { const before = said; said = get(); return !isDeepStrictEqual(before, said); }

  /** Has this been the same for so long? */
  function steady(what, value, long) {
    if (!seen.has(what) || seen.get(what).value !== value) seen.set(what, { value, since: time });
    return time - seen.get(what).since >= long;
  }
  function tick() {
    const at = now();
    const step = at - (last.at ?? at);
    if (step > 0 && step < LEAP) time += step;
    if (step < 0) happened = happened.map((h) => ({ ...h, at: h.at + step })); // as long ago as before the clock was put back
    last.at = at;
  }

  /** Where this one frame has the player, and whether the game says it or only leaves something out. */
  function whereIs({ game: { state, mode }, actor }) {
    if (state !== 'playing') return [state, state !== ''];
    if (/^EA_/i.test(mode)) return ['other', true]; // Arena Commander and the like
    const [system = home] = pathOf(actor);
    if (actor?.named && (/^SC_Default$/i.test(mode) || isSystem(system?.name))) return ['here', true];
    return [actor?.named && (mode || system) ? 'other' : 'soon', false];
  }

  // --- What happened ---
  function event(what, here, path) {
    const without = (...gone) => happened.filter((h) => !gone.includes(h.what));
    if (['seat', 'respawn', 'spawn'].includes(what)) happened = without('down');
    if (['dead', 'respawn', 'spawn'].includes(what)) flight = {}; // the next ship of that kind is another one
    if (!here || !LASTS[what]) return;
    happened = [...without('down', what), { what, at: now(), path }];
    lay = false;
  }
  /** Nobody says that a friend helped. Walking or sitting for a while does, once the game has said that the player did neither. */
  function getUp({ motion }) {
    const up = motion === 'foot' || motion === 'seat';
    if (!up) lay = true;
    if (steady('up', up, WALKS) && up && lay) happened = happened.filter((h) => h.what !== 'down');
  }

  // --- The player ---
  /** A gauge in steps, with some give: one on the edge between two steps stays where it was. */
  function level(what, old, share) {
    if (!steady(what, share, share ? 0 : NO_LEVEL)) return old;
    return share && old !== null && Math.abs(share - old) <= 0.5 / STEPS + GIVE ? old : share && Math.round(share * STEPS) / STEPS;
  }
  function player({ money, crime, place, food, water }, path) {
    const fresh = { food: level('food', facts.food, food), water: level('water', facts.water, water) };
    if (money !== null && steady('money', money, money ? STAYS : NO_MONEY)) fresh.money = money;
    const law = place?.law?.name || place?.law?.id || null;
    // Without a law nobody counts crimes, so 0 says nothing there.
    if (crime !== null && steady('crime', `${crime} ${law}`, !crime && facts.crime ? NO_CRIME : STAYS)) Object.assign(fresh, { law, crime: crime || (law ? 0 : null) });
    // Where they were last says nothing about now. So it also goes when the game can't make up its mind about the next place. That one gets some time to come first.
    const is = JSON.stringify(path);
    const left = !!facts.place && is !== JSON.stringify(facts.place.path);
    const long = steady('left', left, path.length ? 2 * STAYS : STAYS);
    if (steady('place', is, STAYS)) fresh.place = path.length ? { path } : null; else if (left && long) fresh.place = null;
    return fresh;
  }

  // --- The ship ---
  /** One that is missing from some frames, while the player goes on sitting, is still there. */
  function rideOf({ vehicle, actor }) {
    const isThere = !!(vehicle?.name || vehicle?.model);
    const gone = steady('ride', isThere, STAYS) || actor.motion !== 'seat';
    if (isThere) ride = vehicle; else if (gone) ride = null;
    return ride;
  }
  function shipOf(vehicle, pilot) {
    if (!vehicle) return null;
    const { name, model, type, landed, fuel, jumpFuel } = vehicle;
    const old = facts.ship?.model === model && facts.ship.name === name ? facts.ship : null;
    if (!old) for (const what of ['fuel', 'jumpFuel']) seen.delete(what);
    const stays = steady('landed', landed, STAYS); // it can shake on its landing gear
    return { name, model, type, pilot, landed: stays || !old ? landed : old.landed, fuel: level('fuel', old?.fuel ?? null, fuel), jumpFuel: level('jumpFuel', old?.jumpFuel ?? null, jumpFuel) };
  }
  function tripOf(travel) {
    if (travel?.state !== 'traveling') return null;
    return { to: travel.to?.name ? travel.to : facts.trip?.to ?? null, arrives: settle(facts.trip?.arrives, travel.seconds === null ? null : now() + travel.seconds * SEC, 10 * SEC, 10 * SEC) };
  }
  /** What the player has done as the pilot of a ship. */
  function signsOf(vehicle, pilot) {
    const own = pilot && vehicle?.type === 'ship' ? vehicle : null;
    const travels = own?.travel?.state === 'traveling';
    const jumped = steady('travels', travels, FLIES) && travels;
    const landed = own?.landed ?? null;
    const sure = steady('gear', landed, FLIES);
    const without = steady('controls', !!own, BLINK);
    if (!own) { if (without) Object.assign(flight, { stood: false, left: true }); return facts.signs; } // somebody else may take off with it
    const ship = `${own.model}|${own.name}`;
    if (flight.ship !== ship) flight = { ship, stood: false, up: false };
    const signs = new Set(facts.signs).add('seat');
    if (jumped) signs.add('jump');
    if (landed && flight.left && flight.air) flight.up = false; // or land it
    if (landed !== null) Object.assign(flight, { left: false, air: !landed });
    if (landed) flight.stood = true;
    if (sure && landed === false && flight.stood) { signs.add('takeoff'); flight.up = true; }
    if (sure && landed && flight.up) signs.add('landed');
    return [...signs];
  }

  // --- The tracked job ---
  const isTold = (job) => !!job?.revision && !!(job.details?.id || job.details?.title);
  function remember({ revision, details }) {
    known.set(revision, details);
    if (known.size > JOBS) known.delete(known.keys().next().value);
  }
  function jobOf(job, gameTime) {
    const revision = job?.revision || 0;
    const stays = steady('job', revision, STAYS);
    if (isTold(job)) told.add(revision);
    if (!revision) tracked = null;
    else if (told.has(revision) || stays) tracked = known.get(revision) ?? tracked; // a number from before the menu may be another job by now, so its own details get some time to come
    if (!tracked) return null;
    const { id, title, from, step, done, total, endsAt } = tracked;
    return { id, title, from, step, done, total, endsAt: settle(facts.job?.endsAt, endsAt && gameTime ? now() + endsAt - gameTime : null, 2 * SEC, SEC) }; // the game's clock and this one can be hours apart
  }

  function leave() { seen.clear(); told.clear(); [tracked, home, ride, flight] = [null, null, null, {}]; }

  return {
    /** Looks at the next frame. True when `get()` says something new. */
    take(frame) {
      tick();
      const { header, actor, events } = frame;
      const path = pathOf(actor);
      const [where, sure] = whereIs(frame);
      const was = facts.where === 'here';
      const isHere = where === 'here';
      const gone = steady('here', isHere, STAYS);
      if (isTold(actor?.job)) remember(actor.job);
      const again = header.sequence === last.sequence && isDeepStrictEqual(events, last.events); // the game sent the same frame once more
      if (!again) for (const e of events) event(e, was || isHere, facts.place?.path ?? path);
      last = { ...last, sequence: header.sequence, events };
      if (isHere) {
        const vehicle = rideOf(frame);
        const pilot = actor.role === 'pilot';
        getUp(actor);
        [home = home] = path;
        facts = { ...facts, where, ...player(actor, path), ship: shipOf(vehicle, pilot), trip: tripOf(vehicle?.travel), job: jobOf(actor.job, header.time), signs: signsOf(vehicle, pilot) };
      } else if (!was || sure || gone) { // what is only missing for a moment changes nothing
        leave();
        facts = { ...NOTHING, where };
      }
      return news();
    },
    /** The line is cut. Only what happened to the player still counts. True when `get()` says something new. */
    drop() {
      leave();
      known.clear();
      facts = NOTHING;
      return news();
    },
    get,
  };
}

module.exports = { createFacts };
