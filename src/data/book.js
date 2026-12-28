'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { readFile, saveFile, patiently, whyNot, BUSY } = require('./store');
const { read: session, KEEP: SESSIONS } = require('./sessions');
const { read: cargo, readAsk } = require('./hold');
const { read: trade } = require('./trades');
const { read: refined } = require('./refined');
const { read: split, readDone, KEEP: SPLITS } = require('./split');
const { read: danger } = require('./danger');

const COACH = () => ({
  on: true, asked: false, level: null, home: null, shipId: null, money: null, minutes: null, crew: null, likes: [], risk: null, // the player's answers
  done: [], skipped: [], at: null, // steps of the guide, and the one it stands at if that isn't simply the first open one
  start: null, // the step they said they are at when they began. What comes before it is behind them
  last: null, // the step ticked or skipped last, { id, what, at, others, from }: what was ticked with it, and where the guide stood before
  passed: null, // whether they went on without saying how well they know the game
  log: [], reached: {}, // every amount of money typed in or told by the game, and when each milestone was first seen
});
const EMPTY = () => ({
  goals: [], ticks: {}, owned: [], pins: [], hangar: null, notes: '', timers: [], stash: [],
  rep: {}, repAt: {}, repIn: {}, repAll: false, // standing by ladder, when each was noted, which rank that was then, and whether there is none beside these
  did: {}, crime: null, reads: [], // finished jobs with their time, CrimeStat, and what was read off the screen lately
  told: {}, // when the game itself told the money, the CrimeStat and the ship, under which law, which ship that was, and the cargo space that came with one
  follow: null, way: null, // the one thing the player is led through, { kind, id, since, before: { kind, id } }, and the way or trade run in hand, { kind, stops, amounts, run, done, since }, with `plan` when a shop had less of the cargo than that
  fitted: {}, rented: [], // parts put into ships, { shipId: { slotId: partId } }, and the ships that are only rented
  modules: {}, // which module a ship carries that takes several: { plain ship: the ship with it }, or the plain one itself for none
  have: [], swaps: {}, shelves: {}, fabricator: false, // things ticked in packing lists, what is taken in place of another one, and whether the machine for blueprints is there
  watched: {}, // what was true when a thing was pinned: { at, sold, made }, whether a shop had it and whether a job for its blueprint was known
  spots: {}, // how far the player is in the step of a goal that is done waypoint by waypoint, { goalId: { step, n } }: n of its points are behind them
  started: {}, touched: {}, // when a goal was begun, and when something last happened in it
  reading: null, events: {}, // where a guide was left, { title, heading, piece, at }, and when the player said that an event of the game runs
  stores: {}, // what the Freight Manager showed last in each place, { 'Stanton|Port Tressler': { at, all: { commodity: SCU } } }, only when the whole list was read. The next reading there is held against it
  sessions: [], // what the last sessions of play brought, see sessions.js. The game told it
  hold: [], holdAsk: null, // the cargo aboard their ships, worked out from the money, and the one question about it, see hold.js
  trades: [], // what was bought and sold, with what it brought, see trades.js
  refined: [], // orders at a refinery, see refined.js
  split: null, splits: [], // the money that is being split, with who came along, and the last finished ones, the newest first, see split.js
  danger: [], // places where the player was attacked, as they marked them, see danger.js
  digs: {}, // how many minutes the player takes to fill the hold of a ship, { shipId: { set, seen } }: what they said, and their last rounds
  coach: COACH(),
});
const READS = 10; // readings to keep
const WORST_CRIME = 5;
const LOG = 500; // amounts to keep
const CLOSE = 300000; // the game tells every change, and of those in this time only the newest is kept
const DAY = 86400000;
const LAST = 8.64e15; // no date is further away
const LEADS = ['way', 'run']; // what is followed from place to place
const kindOf = (v) => (Array.isArray(v) ? 'list' : v === null ? 'nothing' : typeof v);
const isObject = (v) => kindOf(v) === 'object';
const newId = () => randomUUID().slice(0, 8);
const crimeOf = (v) => Math.min(WORST_CRIME, Math.max(0, Math.round(v)));
/** An id is text, and none of the names that every object has. */
const isId = (x) => typeof x === 'string' && x !== '' && !(x in {});
/** A number, also as the text of a field. NaN for everything else, so an empty field is not 0. */
const numberOf = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN);
const wordsOf = (v) => (typeof v === 'string' || Number.isFinite(v) ? String(v).trim() : '');

/** Where the player was when the way in hand, or the one that waits, began. Its steps are counted from there. */
const beganAt = ({ follow, way }) => [way, follow?.before?.way].flatMap((w) => w?.stops ?? []).find((s) => s.from)?.from ?? null;
/** Both without that place: the game told it, so it goes with the rest of what that told. */
function placeless({ follow = null, way = null }) {
  const bare = (w) => (Array.isArray(w?.stops) ? { ...w, stops: w.stops.map((s) => { if (!isObject(s)) return s; const { from, ...stop } = s; return stop; }) } : w);
  return { follow: isObject(follow?.before) ? { ...follow, before: { ...follow.before, way: bare(follow.before.way) } } : follow, way: bare(way) };
}

/**
 * What stands in a saved file, put right. It can come from another version of the helper, or somebody has edited it. What a newer version added stays,
 * a number saved as text is a number, and what can't be true is left out: an amount below nothing, or a time that is no date. `lost` says whether anything had to be. Null if it is no notebook at all.
 */
function understand(raw, now) {
  let saved = null;
  try { saved = JSON.parse(raw); } catch { /* damaged */ }
  if (!isObject(saved)) return null;
  let lost = false;
  const drop = () => { lost = true; return null; };
  const number = (v) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return Number.isFinite(n) ? n : v == null ? null : drop(); };
  const amount = (v) => { const n = number(v); return n === null || n >= 0 ? n : drop(); };
  const time = (v) => { const n = number(v); return n === null || (n > 0 && n <= LAST) ? n : drop(); };
  const lights = (v) => { const n = time(v); return n === null || (Number.isInteger(n) && n <= now + DAY) ? n : drop(); }; // somebody saw them, so that is not ahead of us, or this clock was wrong then
  const text = (v) => (typeof v === 'string' ? v : v == null ? null : drop());
  const own = (v) => { const id = text(v); return isId(id) ? id : newId(); };
  const list = (v, read) => (Array.isArray(v) ? v.map(read).filter((x) => x !== null) : (v != null && drop(), []));
  const maybe = (v, fits) => (v == null ? null : fits(v) ? v : drop());
  const each = (map, read) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, read(v)]).filter(([, v]) => v !== null));
  /** The fields that `kinds` names, each read as what it has to be. The others stay. */
  const fields = (x, kinds) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, Object.hasOwn(kinds, k) ? kinds[k](v) : v]));
  /** Every field of the kind it has to be. */
  const filled = (from, empty) => {
    const out = { ...empty, ...from };
    for (const [k, base] of Object.entries(empty)) if (base !== null && kindOf(out[k]) !== kindOf(base)) { if (out[k] != null) drop(); out[k] = base; }
    return out;
  };
  const step = (s) => {
    if (!isObject(s) || !text(s.text)?.trim()) return drop();
    const { tips, ...rest } = s;
    return { ...rest, id: own(s.id), need: amount(s.need) || null, have: amount(s.have) ?? 0, unit: text(s.unit) ?? '', done: !!s.done, ...(Array.isArray(tips) && { tips: list(tips, text) }) };
  };
  const goal = (g) => (isObject(g) && text(g.title)?.trim() ? { ...fields(g, { addedAt: time }), id: own(g.id), from: isObject(g.from) ? g.from : null, steps: list(g.steps, step) } : drop());
  const sound = (w) => isObject(w) && [w.rep, w.repAt, w.repIn, w.money].every((x) => x === undefined || isObject(x)) && (w.did === undefined || Array.isArray(w.did)) && (w.crime == null || Number.isFinite(w.crime));
  const reading = (r) => { const at = time(r?.at); return at !== null && Array.isArray(r.lines) && sound(r.was) ? { ...r, at, lines: list(r.lines, text) } : drop(); }; // what it read is in the book already, so only its place in the list goes

  const good = (x) => (isObject(x) && text(x.id) && amount(x.scu) ? [{ id: x.id, scu: amount(x.scu) }] : []);
  const timer = (t) => { const until = time(t?.until); const [first] = good(t?.load); const more = Array.isArray(t?.load?.more) ? t.load.more.flatMap(good) : []; const load = first ? { load: { ...first, ...(more.length && { more }) } } : {}; return until ? { id: own(t.id), text: text(t.text) || 'Timer', until, told: t.told === true, ...load } : drop(); };
  const kept = (s) => { const [what, place] = [text(s?.what)?.trim(), text(s?.place)?.trim()]; return what && place ? { id: own(s.id), what, entryId: text(s.entryId), place, amount: amount(s.amount) || 1, at: time(s.at), ...(time(s.readAt) && { readAt: time(s.readAt), readScu: amount(s.readScu), ...(s.least === true && { least: true }), ...(s.own === true && { own: true }) }) } : drop(); };
  const store = (x) => (isObject(x?.all) && time(x.at) ? { at: time(x.at), all: each(x.all, amount) } : drop());
  const named = (x) => isObject(x) && !!text(x.kind);
  /** A stop, what is done there, and where the way began: whatever hangs on it is known by the name of its field. */
  const part = (v) => (v == null ? null : isObject(v) ? fields(v, STOP) : drop());
  const parts = (v) => (Array.isArray(v) ? list(v, part) : part(v));
  const STOP = {
    place: text, system: text, placeId: text, short: text, id: text, stash: text, job: text, how: text, key: text, method: text, count: amount, scu: amount, pay: amount, top: amount, at: time,
    from: part, refine: part, buy: parts, sell: parts, load: parts,
  };
  function stop(s) {
    if (s && typeof s === 'string') return s;
    const got = part(s);
    if (!got?.place) return drop();
    return got.from == null || got.from.place ? got : { ...got, from: drop() };
  }
  /** The trade loop a run belongs to: which flight of it, in which round, and what the flights before brought. */
  const loop = (x) => (text(x.key) && Number.isInteger(x.n) && x.n >= 0 && amount(x.lap) ? { key: text(x.key), n: x.n, lap: amount(x.lap), made: number(x.made) ?? 0, ...(amount(x.was) && { was: amount(x.was) }), ...(text(x.last) && { last: text(x.last) }) } : drop());
  const under = (w) => (maybe(w, (x) => named(x) && Array.isArray(x.stops)) ? {
    ...w, stops: list(w.stops, stop), amounts: maybe(w.amounts, isObject) && each(w.amounts, (n) => amount(n) || null), run: text(w.run), ...(w.plan !== undefined && { plan: amount(w.plan) || null }), ...(w.loop !== undefined && { loop: maybe(w.loop, isObject) && loop(w.loop) }),
    done: list(w.done, (d) => (typeof d === 'string' || Number.isFinite(d) ? d : drop())), since: time(w.since),
  } : null);
  /** What is followed and the way in hand. Without a place to go to nobody can follow a way or a run, and what waited comes in its place. */
  function inHand(f, w) {
    const way = under(w);
    if (!maybe(f, named)) return { follow: null, way };
    const leads = (kind, along) => !LEADS.includes(kind) || !!along?.stops.length || (drop(), false);
    const waits = maybe(f.before, named) && fields(f.before, { id: text, since: time, way: under });
    const before = waits && leads(waits.kind, waits.way) ? waits : null;
    if (leads(f.kind, way)) return { follow: { ...f, id: text(f.id), since: time(f.since), before }, way };
    if (!before || before.kind === 'path') return { follow: null, way: null };
    const { kind, id = null, since = null, way: along = null } = before;
    return { follow: { kind, id, since, before: null }, way: along };
  }
  const known = (w) => (isObject(w) ? { ...w, at: time(w.at), sold: w.sold === true, made: w.made === true } : drop());
  const page = (r) => (maybe(r, (x) => isObject(x) && !!text(x.title)) ? { ...r, heading: text(r.heading), piece: amount(r.piece) ?? 0, at: time(r.at) } : null);
  const sum = (x) => { const [at, money] = [time(x?.at), amount(x?.money)]; return at !== null && money !== null ? { ...x, at, money } : drop(); };

  const book = filled(saved, EMPTY());
  const coach = filled(book.coach, COACH());
  const crime = number(book.crime);
  const marks = { money: time, crime: time, law: text, ship: time, shipId: text, scu: amount };
  Object.assign(book, {
    goals: list(book.goals, goal), ticks: each(book.ticks, (ids) => (Array.isArray(ids) ? list(ids, text) : drop())), owned: list(book.owned, text), pins: list(book.pins, text), hangar: lights(book.hangar), timers: list(book.timers, timer), stash: list(book.stash, kept),
    rep: each(book.rep, (v) => { const n = number(v); return n === null ? null : Math.round(n); }), repAt: each(book.repAt, time), repIn: each(book.repIn, (r) => (typeof r?.name === 'string' && Number.isFinite(r.min) ? r : drop())),
    did: Object.fromEntries(Object.entries(book.did).filter(([, at]) => at != null && at !== false).map(([id, at]) => [id, time(at)])), crime: crime === null ? null : crimeOf(crime), reads: list(book.reads, reading).slice(0, READS),
    ...inHand(book.follow, book.way), fitted: each(book.fitted, (slots) => (isObject(slots) ? each(slots, text) : drop())), rented: list(book.rented, text), modules: each(book.modules, text), have: list(book.have, text), swaps: each(book.swaps, text), shelves: each(book.shelves, time),
    watched: each(book.watched, known), spots: each(book.spots, (x) => (isObject(x) && isId(x.step) && Number.isInteger(x.n) && x.n >= 0 ? { step: x.step, n: x.n } : drop())), started: each(book.started, amount), touched: each(book.touched, (v) => (v === 0 ? null : time(v))), reading: page(book.reading), events: each(book.events, time), stores: each(book.stores, store), sessions: list(book.sessions, (x) => session(x, now) ?? drop()).slice(-SESSIONS),
    hold: list(book.hold, (x) => cargo(x, now) ?? drop()), holdAsk: book.holdAsk == null ? null : readAsk(book.holdAsk, now) ?? drop(), trades: list(book.trades, (x) => trade(x, now) ?? drop()), refined: list(book.refined, (x) => refined(x, now) ?? drop()),
    split: book.split == null ? null : split(book.split) ?? drop(), splits: list(book.splits, (x) => readDone(x, now) ?? drop()).slice(0, SPLITS), danger: list(book.danger, (x) => danger(x, now) ?? drop()),
    digs: each(book.digs, (x) => (isObject(x) ? { set: amount(x.set) || null, seen: list(x.seen ?? [], (n) => amount(n) || drop()).slice(-10) } : drop())),
    told: Object.fromEntries(Object.entries(book.told).map(([k, v]) => [k, Object.hasOwn(marks, k) ? marks[k](v) : v]).filter(([, v]) => v !== null)),
    coach: {
      ...coach, money: amount(coach.money), done: list(coach.done, text), skipped: list(coach.skipped, text), at: text(coach.at), start: text(coach.start), last: maybe(coach.last, isObject) && fields(coach.last, { id: text, what: text, at: time, others: (ids) => list(ids, text), from: text }), // the answers are checked where they are used
      log: list(coach.log, sum).slice(-LOG), reached: each(coach.reached, time),
    },
  });
  return { book, lost };
}

/**
 * Everything the player writes down: goals, ticks, blueprints owned, rep, pins and notes. One file. What was in it is never gone for good:
 * a file the helper can't make sense of is kept beside the new one, and `trouble` says so in words for the player.
 * A change counts at once, also when it can't be saved. Then `onFail` is called, since whoever made the change gets an error and tells nobody.
 */
function createBook(file, { now = Date.now, onFail = () => {} } = {}) {
  const [dir, name] = [path.dirname(file), path.basename(file, '.json')];
  let book = EMPTY();
  let trouble = null;
  let shut = false; // the file could be neither read nor put aside. Then nothing is saved, because that would write over it
  let failed = null; // what the last try to open or to save it ended with
  let holds = 0; // changes that are saved together
  let changed = false;

  function write() {
    if (shut) throw new Error('This could not be saved, because another program is using the file with your notes. Close it, then start the helper again.');
    try { saveFile(file, JSON.stringify(book, null, 1)); } catch (err) { console.error(err); failed = err; throw new Error(`This could not be saved. ${BUSY.includes(err.code) ? `Is this file write-protected, or open in another program? ${file}` : 'Is the disk full?'}`); }
    changed = false;
    return book;
  }
  function save() {
    changed = true;
    if (holds) return book;
    try { return write(); } catch (err) { onFail(); throw err; }
  }
  /** For what is only noted in passing: it is noted again the next time. */
  const saveIfPossible = () => { changed = true; if (!holds) try { write(); } catch { /* said already */ } return book; };

  try {
    const text = readFile(file);
    const got = text === null ? null : understand(text, now());
    if (got) book = got.book;
    if (text !== null && (!got || got.lost)) {
      const kept = `${name}-damaged-${Date.now()}.json`;
      const where = `The file as it was is kept: "${kept}" in the folder ${dir}.`;
      if (got) { fs.copyFileSync(file, path.join(dir, kept)); saveIfPossible(); trouble = `Part of your goals, ranks and notes could not be read and is left out. ${where}`; } else { patiently(() => fs.renameSync(file, path.join(dir, kept))); trouble = `Your goals, ranks and notes could not be read, so they start empty. ${where}`; }
    }
  } catch (err) {
    console.error('The file with the notes could not be opened:', err.message);
    shut = true;
    failed = err;
    trouble = `Your goals, ranks and notes could not be opened, most likely because another program is using ${file}. Close it, then start the helper again. Until then nothing you write down is saved.`;
  }

  /** With one amount too many, the oldest one that the game told goes, but not the one this session began with. What the player typed goes only when there is no other. */
  function fit(log) {
    if (log.length <= LOG) return log;
    const start = log.findLastIndex((x) => x.start);
    return log.toSpliced(Math.max(0, log.findIndex((x, i) => x.told && i !== start && i < LOG)), 1);
  }
  // Whatever asks for them may hand over anything. What is no id is not written down, or the next start would call the notebook damaged.
  const toggle = (list, id, on) => { const rest = list.filter((x) => x !== id); return on && isId(id) ? [...rest, id] : rest; };
  const goal = (id) => book.goals.find((g) => g.id === id);
  const stepOf = (goalId, stepId) => goal(goalId)?.steps.find((s) => s.id === stepId);
  const put = (map, id, value) => { if (value == null) delete map[id]; else if (isId(id)) map[id] = value; };
  const touch = (goalId, at = now()) => put(book.touched, goalId, at);
  /** A step that is done has no waypoints left. */
  const passed = (goalId, stepId) => { if (book.spots[goalId]?.step === stepId) delete book.spots[goalId]; };
  const makeStep = (s) => {
    const most = numberOf(s.need);
    const need = most > 0 && Number.isFinite(most) ? most : null;
    const have = Math.min(Math.max(numberOf(s.have) || 0, 0), need ?? 0);
    const tips = Array.isArray(s.tips) ? s.tips.filter((t) => typeof t === 'string' && t.trim()).slice(0, 8).map((t) => t.trim().slice(0, 300)) : [];
    const { id: ladder, name: rank } = isObject(s.rank) ? s.rank : {};
    const asks = typeof ladder === 'string' && typeof rank === 'string' && { rank: { id: ladder, name: rank } }; // a step that follows a standing
    return { id: newId(), text: wordsOf(s.text), need, have, unit: typeof s.unit === 'string' ? s.unit : '', done: need != null ? have >= need : !!s.done, ...(tips.length && { tips }), ...asks };
  };

  return {
    get: () => book, trouble, shut,
    /** Why the notes can't be saved, in one sentence for the player, and null when they can. What is not saved yet is tried once more. */
    stuck() { if (changed) saveIfPossible(); return shut || changed ? whyNot(failed, file) : null; },
    /** Several changes, saved as one. */
    once(change) {
      holds++;
      try { return change(); } finally { if (!--holds && changed) save(); }
    },
    /** The helper closes: one more try for what could not be saved. */
    keep() { if (changed) saveIfPossible(); },
    tick(goalId, stepId, on) {
      if (!isId(goalId) || !isId(stepId)) return book;
      book.ticks[goalId] = toggle(book.ticks[goalId] ?? [], stepId, on);
      if (on) passed(goalId, stepId);
      touch(goalId);
      return save();
    },
    addGoal({ title, steps, from }) {
      const name = wordsOf(title);
      if (!name) throw new Error('Give the goal a name first.');
      const g = { id: newId(), title: name, from: isObject(from) ? from : null, addedAt: now(), steps: (Array.isArray(steps) ? steps : []).filter(isObject).map(makeStep).filter((s) => s.text) };
      book.goals.unshift(g);
      touch(g.id, g.addedAt);
      save();
      return g;
    },
    removeGoal(id) { book.goals = book.goals.filter((g) => g.id !== id); put(book.started, id, null); put(book.spots, id, null); touch(id, null); return save(); },
    /** `was` is a step that was removed, with its place `at`: it comes back as it stood. */
    addStep(goalId, text, was = null) {
      const [g, old] = [goal(goalId), isObject(was) ? was : {}];
      const s = makeStep({ ...old, text });
      if (!g || !s.text) return save();
      if (isId(old.id) && !g.steps.some((x) => x.id === old.id)) s.id = old.id;
      g.steps.splice(Number.isInteger(old.at) && old.at >= 0 ? old.at : g.steps.length, 0, s);
      touch(goalId);
      return save();
    },
    removeStep(goalId, stepId) { const g = goal(goalId); if (g) { g.steps = g.steps.filter((s) => s.id !== stepId); touch(goalId); } return save(); },
    check(goalId, stepId, done) { const s = stepOf(goalId, stepId); if (s) { if (done) passed(goalId, stepId); s.done = !!done; if (s.need != null) s.have = done ? s.need : Math.min(s.have, 0); touch(goalId); } return save(); },
    count(goalId, stepId, have) {
      const [s, n] = [stepOf(goalId, stepId), have == null ? 0 : numberOf(have)];
      if (s?.need == null || !Number.isFinite(n)) return book;
      s.have = Math.min(Math.max(n, 0), s.need);
      s.done = s.have >= s.need;
      touch(goalId);
      return save();
    },
    /** 0: put back among the others, with its ticks. Null: not begun after all. */
    setStarted(goalId, at) { put(book.started, goalId, at); if (at != null) touch(goalId, at || null); return save(); },
    touch(goalId, at) { touch(goalId, at); return save(); },
    /** So many waypoints of this step are behind the player. Null: they stand at the first one of the step that is next. */
    setSpot(goalId, spot) { put(book.spots, goalId, spot?.n >= 0 && isId(spot.step) ? { step: spot.step, n: Math.floor(spot.n) } : null); return save(); },
    /** `x` is { set, seen }, see EMPTY. */
    setDig(shipId, x) { put(book.digs, shipId, x.set || x.seen.length ? x : null); return save(); },
    setFollow(f) { book.follow = f ? { kind: f.kind, id: f.id ?? null, since: f.since ?? now(), before: f.before ?? null } : null; return save(); },
    forgetPlace() { Object.assign(book, placeless(book)); return save(); },
    setWay(w) { book.way = w ? { kind: w.kind, stops: w.stops ?? [], amounts: w.amounts ?? null, run: w.run ?? null, ...(w.plan && { plan: w.plan }), ...(w.loop && { loop: w.loop }), done: w.done ?? [], since: w.since ?? now() } : null; return save(); },
    /** One part goes into all these slots. Null: they are as the ship came. */
    setFitted(shipId, slotIds, partId) {
      if (!isId(shipId) || (partId != null && !isId(partId))) return book;
      const slots = { ...book.fitted[shipId] };
      for (const id of [slotIds].flat()) put(slots, id, partId);
      put(book.fitted, shipId, Object.keys(slots).length ? slots : null);
      return save();
    },
    setModule(shipId, withId) { if (isId(shipId) && isId(withId)) put(book.modules, shipId, withId); return save(); },
    setRented(shipId, on) { book.rented = toggle(book.rented, shipId, on); return save(); },
    setHave(entryId, on) { book.have = toggle(book.have, entryId, on); return save(); },
    setSwap(entryId, otherId) { if (otherId == null || isId(otherId)) put(book.swaps, entryId, otherId); return save(); },
    /** Shops where the player found less of a cargo than they wanted, with the time: { 'commodity|x:12': at }. */
    setShelves(all) { book.shelves = { ...all }; return save(); },
    setFabricator(on) { book.fabricator = !!on; return save(); },
    setEvent(name, at) { put(book.events, name, at); return save(); },
    setReading(r) { book.reading = r ? { title: r.title, heading: r.heading ?? null, piece: r.piece ?? 0, at: r.at ?? now() } : null; return saveIfPossible(); },
    setOwned(uuid, on) { book.owned = toggle(book.owned, uuid, on); return save(); },
    /** `known` is what is true about the thing right now, so that a change can be told later. */
    pin(entryId, on, known = null) { book.pins = toggle(book.pins, entryId, on); put(book.watched, entryId, on ? known : null); return save(); },
    /** Null takes a standing back to not known. Below zero they are hostile. `rank` is the one it is in today, { name, min }. */
    setRep(track, value, at = now(), rank = null) {
      const n = Math.round(numberOf(value));
      if (value !== null && !Number.isFinite(n)) return book;
      for (const [k, v] of Object.entries({ rep: value === null ? null : n, repAt: at, repIn: rank })) put(book[k], track, value === null ? null : v);
      return save();
    },
    /** The same standing was seen again. */
    seeRep(track, at) { if (book.rep[track] != null) put(book.repAt, track, at); return save(); },
    /** Which rank they were in when they were noted, for standings from before the helper kept that. */
    setRepIn(ranks) { Object.assign(book.repIn, ranks); return saveIfPossible(); },
    setRepAll(on) { book.repAll = !!on; return save(); },
    /** Null: not known. */
    setCrime(value) {
      const n = value == null ? null : numberOf(value);
      if (n !== null && !Number.isFinite(n)) return book;
      book.crime = n === null ? null : crimeOf(n);
      return save();
    },
    setDid(ids, on, at = now()) { for (const id of ids.filter(isId)) if (on) book.did[id] ??= at; else delete book.did[id]; return save(); },
    /** The player wrote something down themselves: `forget` takes it out of what each reading would give back. */
    typed(forget) { for (const r of book.reads) forget(r.was); return save(); },
    addRead(read) { book.reads = [read, ...book.reads].slice(0, READS); return save(); },
    undone(at) { const r = book.reads.find((x) => x.at === at); if (r) r.undone = true; return save(); },
    /** Marks what came from the game. Null takes a mark away. */
    setTold(marks) {
      if (Object.entries(marks).every(([k, v]) => (book.told[k] ?? null) === v)) return book;
      book.told = Object.fromEntries(Object.entries({ ...book.told, ...marks }).filter(([, v]) => v !== null));
      return save();
    },
    setHangar(start) { book.hangar = Number.isFinite(start) ? Math.round(start) : null; return save(); },
    setTimers(list) { book.timers = list.map((t) => ({ id: t.id ?? newId(), text: t.text || 'Timer', until: t.until, told: !!t.told, ...(t.load && { load: t.load }) })); return save(); },
    setStash(list) { book.stash = list.map((s) => ({ ...s, id: s.id ?? newId() })); return save(); },
    setStores(all) { book.stores = { ...all }; return save(); },
    /** One is known by when it began. The oldest goes when there are too many. */
    setSession(x) { const i = book.sessions.findIndex((y) => y.began === x.began); book.sessions = (i < 0 ? [...book.sessions, x] : book.sessions.with(i, x)).slice(-SESSIONS); return save(); },
    setHold(list) { book.hold = list; return save(); },
    setTrades(list) { book.trades = list; return save(); },
    setRefined(list) { book.refined = list; return save(); },
    setSplit(split, done) { book.split = split; book.splits = done; return save(); },
    setDanger(list) { book.danger = list; return save(); },
    /** Null: nothing is open. */
    setHoldAsk(q) { book.holdAsk = q; return save(); },
    forgetSessions() { book.sessions = []; return save(); },
    setNotes(text) { if (text == null || typeof text === 'string' || Number.isFinite(text)) book.notes = String(text ?? ''); return save(); },
    setCoach(answers) { Object.assign(book.coach, answers); return save(); },
    /** `what` is done, skip or undo. `at` is the step the guide stands at afterwards. */
    coachStep(id, what, at) {
      if (!isId(id)) return book;
      const c = book.coach;
      Object.assign(c, { done: toggle(c.done, id, what === 'done'), skipped: toggle(c.skipped, id, what === 'skip'), at });
      return save();
    },
    coachMoney(money, at) { const c = book.coach; Object.assign(c, { money, log: fit([...c.log, { at, money }]) }); return save(); },
    /** An amount from the game. The `first` one after connecting starts a session and stays. A later one takes the place of the last if that is only minutes old, and remembers the most there was. */
    coachTold(money, at, first) {
      const c = book.coach;
      const last = c.log.at(-1);
      const again = !first && at - last?.from < CLOSE;
      const most = again ? Math.max(last.money, last.most ?? 0) : 0;
      const entry = { at, money, told: true, ...(first ? { start: true } : { from: again ? last.from : at }), ...(most > money && { most }) };
      Object.assign(c, { money, log: fit([...(again ? c.log.slice(0, -1) : c.log), entry]) });
      return save();
    },
    /** Only the first time counts. */
    coachReached(ids, at) { for (const id of ids.filter(isId)) book.coach.reached[id] ??= at; return saveIfPossible(); },
  };
}

module.exports = { createBook, beganAt, placeless };
