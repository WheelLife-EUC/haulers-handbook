'use strict';
// What the game itself tells: how the line to it stands, what goes on there, and what of that is written down.
const { titleFor } = require('../data/missions');
const { SIGNS } = require('../data/coach');
const { beganAt } = require('../data/book');
const { createFacts } = require('../game/facts');
const { createNames } = require('../game/names');

const SEC = 1000;
const MIN = 60 * SEC;
const PAUSE = 5 * SEC; // between two amounts of money that are written down
const BREAK = 10 * MIN; // after so long without an amount from the game a new session starts
const LATELY = 10 * MIN; // a game that was in front so short a while ago is most likely still running
const STARTS = 2 * MIN; // so long it may take from its window to its answer
const SOON = 10 * MIN; // a job that runs out within this time is worth a word
const LOW = 0.2; // and so is food, water or fuel below this
const EMPTY = 0.01; // whoever has some left flies to the next station, a tanker is for the others
const SILENT = 30 * SEC; // a game that sends nothing for so long is no longer in the universe
const MENU = { header: { sequence: 0, time: 0 }, game: { state: 'menu', mode: '' }, actor: null, vehicle: null, events: [] };

const SAYS = {
  off: 'Not connected to the game.',
  key: "The helper needs the passphrase from the game's options.",
  calling: 'Looking for the game…',
  away: 'The game isn\'t answering. It is closed, or "Game Telemetry" in its options is still set to No.',
  asleep: 'The game doesn\'t answer. Once it has loaded, "Game Telemetry" in its options must be set to Yes.',
  wrong: "The game turned this passphrase down. Copy it again in the game's options and paste it here.",
  unset: 'The game has no passphrase yet. Set "Game Telemetry" in its options to No and back to Yes, then click "Game Telemetry Passphrase" to copy it, and paste it here.',
  odd: 'Something answers, but not in a way this version of the helper understands. Everything else works as before.',
  menu: 'Connected. The game is in its main menu.',
  loading: 'Connected. The game is loading.',
  other: "Connected. You aren't in the persistent universe, so nothing is filled in.",
  soon: "Connected. The server hasn't sent your character yet.",
  playing: 'Connected. Money, CrimeStat, place, ship and tracked job fill in by themselves.',
};
const TODO = { key: 'key', wrong: 'key', unset: 'key', away: 'try', asleep: 'try', odd: 'try' }; // what the player can do about it: put in the passphrase, or try again
const HELP = { food: 'hungry-or-thirsty', water: 'hungry-or-thirsty', fuel: 'out-of-fuel', 'jump fuel': 'out-of-fuel', dead: 'lost-things-after-dying', down: 'unconscious' }; // pages of "Something went wrong"
const STEPS = { ...SIGNS, takeoff: [...SIGNS.seat, ...SIGNS.takeoff] }; // of the guide, that are behind whoever was seen doing this

/** Theirs is only a ship they fly themselves, not one they are a guest in, and no car. */
const isTheirs = (ship) => !!ship?.pilot && ship.type === 'ship';
/** The game has copies of its ships for computer players. Some of those have no hold, and whoever takes one over doesn't keep it. */
const isCopy = (ship) => /_(?:AI|Unmanned)(?:_|$)/i.test(ship.model);

module.exports = (ctx) => {
  const { book, settings, vault, now } = ctx;
  const names = createNames(ctx);
  const facts = createFacts({ now, isSystem: names.isSystem });
  const line = ctx.dial({ port: () => settings.get().gamePort, key: vault.get, near: () => near, onFrame, onState });

  const broken = new Set();
  /** Trouble with one thing must not stop the others. It is said once, with where it happened, but never with what the game had sent. */
  function safely(what, run) {
    try { return run(); } catch (err) {
      if (!broken.has(what)) console.error(`Trouble with what the game says (${what}).`, /\n\s+(at .+)/.exec(err?.stack)?.[1] ?? '');
      broken.add(what);
    }
  }

  // --- What goes on, for the screens ---
  let near = false; // is the game in front
  let inFront = false; // the same, but only while it doesn't answer
  let frontAt = -Infinity; // and when it was last. An answer wipes these two: a game that falls silent after that was closed, and just before it was in front
  let cameUp = -Infinity; // when it came to the front without having been there lately
  function stateNow() {
    const state = line.state();
    if (state === 'away') return !inFront && Math.abs(now() - frontAt) >= LATELY ? 'away' : Math.abs(now() - cameUp) < STARTS ? 'calling' : 'asleep';
    if (state !== 'open') return state;
    const { where } = facts.get();
    return where === 'here' ? 'playing' : where || 'menu'; // a game in its main menu may say nothing at all
  }
  /** With the module it has: from its class, else as the player said. */
  const shipOf = (ship) => ctx.coach.asSaid(names.shipOf(ship));
  function shipNow(ship) {
    const e = shipOf(ship);
    return { id: e?.id ?? null, name: e?.name ?? (ship.name || ship.model), cargo: e && !isCopy(ship) ? ctx.coach.holdOf(e) : null, pilot: isTheirs(ship) };
  }
  /** Its places written as on every page: the game says "Area18". */
  function jobNow({ id, title, from, step = null, ...rest }) {
    const m = names.jobOf({ id, title, from });
    return { ...rest, step: step && ctx.m.spell(step), id: m?.uuid ?? null, title: title ? ctx.m.spell(title) : m ? titleFor(m) : 'A job without a name', from: from || null };
  }
  /** Two places far apart can have one name, so the star system they are in goes along. */
  function tripNow({ to, arrives }, place) {
    const [system] = place?.path ?? [];
    const there = to && names.placeOf([...(names.isSystem(system?.name) ? [system] : []), to]);
    return { to: to?.name ?? null, at: there?.around || there?.sells ? there.at : null, arrives };
  }
  function lowNow({ food, water, ship }) {
    const tanks = isTheirs(ship) ? { fuel: ship.fuel, 'jump fuel': ship.jumpFuel } : {};
    return Object.entries({ food, water, ...tanks }).filter(([, share]) => share !== null && share < LOW).map(([what, share]) => ({ what, share, help: /fuel/.test(what) && share >= EMPTY ? 'refuel-repair-restock' : HELP[what] }));
  }
  /** With the ships, places and jobs of the helper instead of the game's. */
  function goingOn(f) {
    const { place, law, money, crime, ship, trip, job, happened } = f;
    const read = (what, x, how) => (x && safely(what, () => how(x))) ?? null;
    return {
      place: read('place', place, ({ path }) => names.placeOf(path)), law, money, crime,
      ship: read('ship', ship, shipNow), trip: read('trip', trip, (x) => tripNow(x, place ?? spot)), job: read('job', job, jobNow), low: lowNow(f),
      happened: read('accident', happened, ({ what, at, path }) => { const p = names.placeOf(path); return { what, at, path: p?.path ?? null, near: p && !p.around ? p.at : null, system: p?.system ?? null, help: HELP[what] }; }), // near: as it is spelled on every page
    };
  }
  function game() {
    const state = stateNow();
    return { on: settings.get().game, key: vault.has, kept: vault.kept, todo: TODO[state] ?? null, now: state === 'playing' ? goingOn(facts.get()) : null, state, says: SAYS[state] };
  }

  const last = { state: 'off', at: -Infinity, text: '' }; // what the screens heard, and when
  let later = null; // tells them what has to wait
  const tellIn = (ms) => { clearTimeout(later); later = setTimeout(tell, ms).unref(); };
  /** A new state is told at once, everything else once a second. */
  const tell = () => safely('telling', () => {
    clearTimeout(later);
    later = null;
    const state = stateNow();
    const wait = state === last.state ? SEC - Math.abs(now() - last.at) : 0;
    if (wait > 0) return tellIn(wait);
    if (line.state() === 'away' && state !== 'away') { // nobody says when that is over
      if (state === 'calling') tellIn(cameUp + STARTS - now()); else if (!inFront) tellIn(frontAt + LATELY - now());
    }
    const answer = game();
    const text = JSON.stringify(answer);
    if (text === last.text) return;
    Object.assign(last, { state, at: now(), text });
    ctx.emit('game', answer);
  });

  // --- What is written down ---
  let said = {}; // what the game said last and the notebook has: { money, crime, law }
  let heard = {}; // when it said something of that last: { money, crime, ship }
  let amount = null; // of money, the newest. It may have to wait
  let paid = -Infinity; // when one was written down last
  let spoke = -Infinity; // when the game said one last, also before its main menu
  let first = true; // does the next one start a session
  let spot = null; // where the player was last: { path, seen }
  let noted = null; // the path of the place that the settings have, as text
  let stands = ''; // where they were and whether their ship had landed when the way they follow was looked at last
  let rests = null; // where the ship they fly stood on its gear last: { ship, place }
  const counted = new Set(); // signs since the line is up that the guide knows of
  const warned = new Map(); // job -> the end that was told

  /** Whatever is new at one moment is saved as one and told as one. */
  function write(due) {
    if (!due.length) return;
    let wrote = false;
    safely('saving', () => book.once(() => { for (const [what, run] of due) if (safely(what, run) !== false) wrote = true; }));
    if (wrote) safely('telling', () => ctx.emit('book', null));
  }
  function noteMoney(at) {
    const isFirst = first || !book.get().coach.log.some((x) => x.told); // or they have emptied their money since
    [said.money, paid, first] = [amount, at, isFirst && amount === 0]; // before it is saved: on a full disk it waits for the next amount, not for the next frame. What comes after a 0 may only have been late, so it was not earned
    ctx.coach.told.money(amount, at, isFirst);
    safely('session', () => ctx.sessions.paid(amount, at));
  }
  /** Flights and prices count from there while the game is closed, too. In space nothing is noted, so the last place stays. */
  function noteSpot() {
    const p = spot && safely('place', () => names.placeOf(spot.path));
    if (p?.at) safely('telling', () => ctx.emit('settings', settings.set({ at: { place: p.at, name: ctx.shop.short(p.at), system: p.system, by: 'game', seen: spot.seen } })));
  }
  function remind(job, at) {
    const left = job?.endsAt ? job.endsAt - at : 0;
    if (left <= 0 || left > SOON || !settings.get().gameNotes) return;
    const key = job.id || job.title;
    if (Math.abs(warned.get(key) - job.endsAt) < MIN) return; // reckoned anew the same end is a little off
    warned.set(key, job.endsAt);
    const minutes = Math.max(1, Math.round(left / MIN));
    ctx.emit('note', `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left for "${jobNow(job).title}"`);
  }
  /** What the game says while the player is in the universe. */
  function hear({ place, money, crime, law, ship, signs, job, happened }) {
    const at = now();
    const due = [];
    let steps = [];
    if (place) spot = { path: place.path, seen: at };
    if (money !== null) {
      if (at - spoke >= BREAK || at < spoke - MIN) [first, said.money] = [true, undefined]; // the computer slept, the game stood in its main menu, or the clock was put back
      [amount, heard.money, spoke] = [money, at, at];
      if (money !== said.money && Math.abs(at - paid) >= PAUSE) due.push(['money', () => { const [spent, known] = [said.money - money, !first]; noteMoney(at); const gone = ctx.next.spent(spent); steps = [...steps, ...gone]; if (known && !gone.length && !safely('refinery', () => ctx.orders.paid(spent))) safely('cargo', () => ctx.hold.paid(spent)); }]); // one payment is one thing
    }
    if (crime !== null) {
      heard.crime = at;
      if (crime !== said.crime || law !== said.law) due.push(['CrimeStat', () => { Object.assign(said, { crime, law }); ctx.you.told.crime(crime, law, at); }]);
    }
    const long = safely('session', () => ctx.sessions.hear({ at, money, job, find: () => names.jobOf(job) }));
    const e = isTheirs(ship) && !isCopy(ship) ? safely('ship', () => shipOf(ship)) : null;
    if (e) {
      heard.ship = at;
      if (e.id !== book.get().told.shipId) due.push(['ship', () => ctx.coach.told.ship(e.id, at)]); // so one they pick to plan with stays until they fly another
    } else if (isTheirs(ship) && book.get().told.ship != null) due.push(['ship', () => { book.setTold({ ship: null, shipId: null }); }]); // that one is no longer the one they fly
    const lost = safely('cargo', () => ctx.hold.hear({ at, shipId: e?.id ?? null, job: !!job, happened }));
    if (lost) due.push(['cargo', lost]);
    const fresh = signs.filter((s) => !counted.has(s));
    if (fresh.length && ctx.coach.guides()) due.push(['guide', () => { for (const s of fresh) counted.add(s); steps = ctx.next.passed(fresh.flatMap((s) => STEPS[s] ?? [])); return steps.length > 0; }]);
    const is = place && JSON.stringify(place.path);
    const stood = JSON.stringify([is, ship?.landed ?? null]);
    if (stood !== stands) {
      stands = stood; // only what is new ticks a step, so one that is taken back stays open
      const off = ship?.landed === false && e && rests?.ship === e.id ? rests : null; // their own ship has just taken off from there
      if (ship?.landed === true && e && place) rests = { ship: e.id, place: place.path }; else if (ship?.landed === false) rests = null;
      if (place) due.push(['way', () => { const gone = ctx.next.see({ ...names.placeOf(place.path), landed: ship?.landed ?? null, off: off && { ship: off.ship, from: names.placeOf(off.place) } }); steps = [...steps, ...gone]; return gone.length > 0; }]);
    }
    if (long && !due.length) due.push(['session', () => { ctx.sessions.keep(); return false; }]); // nobody has to hear that time goes by
    write(due);
    if (steps.length) safely('telling', () => ctx.emit('ticked', steps));
    if (is && is !== noted && !due.length) { noted = is; noteSpot(); } // the money goes into the same file, so never both in one frame
    safely('job', () => remind(job, at));
  }
  /** The player has left the universe, or the line is cut. An amount that had to wait is written down now, and what is marked as from the game was true until a moment ago. */
  function leave() {
    const due = amount !== null && amount !== said.money ? [['money', () => noteMoney(heard.money)]] : [];
    const { told } = book.get();
    const marks = Object.entries(heard).filter(([what, at]) => told[what] != null && told[what] !== at);
    if (safely('session', ctx.sessions.leave)) due.push(['session', () => { ctx.sessions.keep(); return false; }]);
    if (marks.length) due.push(['marks', () => { book.setTold(Object.fromEntries(marks)); }]);
    write(due);
    if (noted) { noted = null; noteSpot(); }
    [said, heard, amount, stands, rests] = [{}, {}, null, '', null];
  }

  // --- The line ---
  let silence = null;
  /** One that makes no sense is skipped. The next one comes in a moment. */
  function onFrame(frame) {
    clearTimeout(silence);
    if (frame !== MENU) silence = setTimeout(onFrame, SILENT, MENU).unref(); // as if it had said so. The line still stands, and what a job is about is sent only once for each line
    safely('a frame', () => {
      const news = facts.take(frame);
      const f = facts.get();
      if (f.where === 'here') hear(f); else leave();
      if (news) tell();
    });
  }
  function onState(state) {
    if (state === 'open') {
      [inFront, frontAt] = [false, -Infinity];
      first = true;
      counted.clear();
      return tellIn(SEC); // whoever plays sends a frame before that and is told at once. Only a game in its main menu may send none
    }
    clearTimeout(silence);
    leave();
    safely('the end of the line', facts.drop);
    tell();
  }
  let started = false;
  let port = null; // the one the line is on. Null while it is off
  /** Does at once what the settings say. */
  function follow() {
    const { game: on, gamePort } = settings.get();
    const was = port;
    port = started && on ? gamePort : null;
    if (port !== was) { if (port === null) line.stop(); else if (was === null) line.start(); else line.retry(); }
    tell();
  }

  async function gameKey(text) {
    if (typeof text !== 'string') return game();
    await vault.set(text);
    line.retry();
    tell();
    return game();
  }
  /** Nothing the game told by itself is left behind. Money, CrimeStat and ship can be emptied where they stand. */
  async function gameForget() {
    try { await vault.forget(); } finally {
      line.retry();
      spot = null;
      if (settings.get().at?.by === 'game') safely('telling', () => ctx.emit('settings', settings.set({ at: null })));
      ctx.next.forget();
      safely('saving', () => { ctx.sights.forgetGame(); ctx.sights.lay(); });
      if (beganAt(book.get())) { safely('saving', () => book.forgetPlace()); safely('telling', () => ctx.emit('book', null)); }
      tell();
    }
    return game();
  }
  /** Somebody who presses twice keeps the line that the first press brought. */
  function gameRetry() {
    if (line.state() !== 'open') line.retry();
    return game();
  }

  const live = () => stateNow() === 'playing';
  ctx.game = {
    /** The place they were in last, and whether they are there right now. */
    here() { if (spot?.seen > now() + MIN) spot = null; /* the clock was put back */ const there = spot && safely('place', () => names.placeOf(spot.path)); return there ? { ...there, seen: spot.seen, live: live() && !!facts.get().place } : null; },
    live,
    /** The money as the game says it now, or null. */
    money: () => (live() ? facts.get().money ?? null : null),
    /** Does the ship they are in stand on its gear? Null outside of one, and when the game doesn't say. */
    landed: () => (live() ? facts.get().ship?.landed ?? null : null),
    /** When the game last said how much money they have, and their CrimeStat. Null when it hasn't since they came into the universe. */
    moneyAt: () => heard.money ?? null, crimeAt: () => heard.crime ?? null,
    /** The place goes with the rest of what the game told. If it is still up, it says so again. */
    forget() { spot = null; },
  };
  last.text = JSON.stringify(game());
  ctx.on('settings', follow);
  ctx.on('data', tell);
  return {
    api: { game, gameKey, gameForget, gameRetry },
    hover: {
      game: {
        /** Before this nobody is called. */
        async start() { started = true; await vault.load(); follow(); },
        stop() { started = false; follow(); },
        front(is) {
          near = !!is;
          if (line.state() === 'open') return;
          const at = now();
          if (is && !inFront) {
            if (Math.abs(at - frontAt) >= LATELY) cameUp = at;
            line.hurry();
          }
          if (is || inFront) frontAt = at;
          inFront = !!is;
          tell();
        },
      },
    },
  };
};
