'use strict';
// What the helper's `game()` answers in every state, with the exact words. The tests hold the real thing against it, and the check of the screens shows the pages with it.
const MIN = 60000;
const none = { on: true, key: true, kept: true, todo: null, now: null };

/** `now` is this computer's time in ms. Ids that depend on the data are null here; whoever shows pages puts real ones in. */
module.exports = (now = Date.now()) => ({
  off: { ...none, on: false, key: false, state: 'off', says: 'Not connected to the game.' },
  key: { ...none, key: false, state: 'key', todo: 'key', says: "The helper needs the passphrase from the game's options." },
  calling: { ...none, state: 'calling', says: 'Looking for the game…' },
  away: { ...none, state: 'away', todo: 'try', says: 'The game isn\'t answering. It is closed, or "Game Telemetry" in its options is still set to No.' },
  asleep: { ...none, state: 'asleep', todo: 'try', says: 'The game doesn\'t answer. Once it has loaded, "Game Telemetry" in its options must be set to Yes.' }, // it was in front a short while ago
  wrong: { ...none, state: 'wrong', todo: 'key', says: "The game turned this passphrase down. Copy it again in the game's options and paste it here." },
  unset: { ...none, state: 'unset', todo: 'key', says: 'The game has no passphrase yet. Set "Game Telemetry" in its options to No and back to Yes, then click "Game Telemetry Passphrase" to copy it, and paste it here.' },
  odd: { ...none, state: 'odd', todo: 'try', says: "Something answers, but not in a way this version of the helper understands. Everything else works as before." },
  menu: { ...none, state: 'menu', says: 'Connected. The game is in its main menu.' },
  loading: { ...none, state: 'loading', says: 'Connected. The game is loading.' },
  other: { ...none, state: 'other', says: "Connected. You aren't in the persistent universe, so nothing is filled in." },
  soon: { ...none, state: 'soon', says: "Connected. The server hasn't sent your character yet." },
  playing: {
    ...none, state: 'playing', says: 'Connected. Money, CrimeStat, place, ship and tracked job fill in by themselves.',
    now: {
      place: { name: 'Area18', path: 'Area18, ArcCorp, Stanton', system: 'Stanton', at: 'Area 18, ArcCorp', around: false, id: null, sells: true },
      law: 'ArcCorp', money: 214500, crime: 0,
      ship: { id: null, name: 'Cutlass Black', cargo: 46, pilot: true },
      trip: null,
      job: { id: null, title: 'Small cargo haul to Area 18', from: 'Covalex', step: 'Deliver 3/5 SCU of Agricium to Area 18', done: 2, total: 5, endsAt: now + 35 * MIN },
      low: [],
      happened: null,
    },
  },
  /** On the way in a ship the helper doesn't know, thirsty, with a job it doesn't know, after dying. */
  rough: {
    ...none, state: 'playing', says: 'Connected. Money, CrimeStat, place, ship and tracked job fill in by themselves.',
    now: {
      place: { name: 'Wreck of the Persephone', path: 'Wreck of the Persephone, Daymar, Crusader, Stanton', system: 'Stanton', at: 'Daymar, Crusader', around: true, id: null, sells: false },
      law: null, money: 950, crime: null,
      ship: { id: null, name: 'Prototype X', cargo: null, pilot: true },
      trip: { to: 'Port Tressler', at: 'Port Tressler, microTech', arrives: now + 2 * MIN },
      job: { id: null, title: 'A job nobody has written down', from: null, step: null, done: 0, total: 0, endsAt: null },
      low: [{ what: 'water', share: 0.15, help: 'hungry-or-thirsty' }, { what: 'jump fuel', share: 0.1, help: 'refuel-repair-restock' }], // food, water, fuel or jump fuel
      happened: { what: 'dead', at: now - 4 * MIN, path: 'Daymar, Crusader, Stanton', near: null, system: 'Stanton', help: 'lost-things-after-dying' }, // or down, with the help "unconscious"
    },
  },
});
