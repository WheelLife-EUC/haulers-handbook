'use strict';
// Reads one message of the game's telemetry service. The numbers of the fields were adapted from the Star Citizen SDK: see NOTICE.txt and LICENSE.txt beside this file.

const LIMIT = 1048576; // bytes. The game never sends a larger one
const LONGEST = 300; // characters of a text
const PLACES = 12; // around the player, the star system first
const EVENTS = 64; // in one frame
const DEEP = 100; // groups inside each other
const bad = (why) => new Error(`This frame can't be read: ${why}`);

// --- What a field holds. `type` is how it is written: 0 a number, 2 a length and then that many bytes, 5 four bytes ---
const whole = { type: 0, take: (n) => (Number.isSafeInteger(n) ? n : null) }; // one below zero is written as a huge one, so it is null too
const yes = { type: 0, take: (n) => n !== 0 };
const word = (...words) => ({ type: 0, take: (n) => words[n - 1] }); // one from a later game is as good as none
const float = { type: 5, take: (x) => (Number.isFinite(x) ? Number(x.toPrecision(7)) : null) }; // it has no more digits than that: 0.9 comes as 0.8999999762
const utf8 = new TextDecoder();
// Broken letters are left out, and so is what can't be seen or turns the text around.
const text = { type: 2, take: (b) => utf8.decode(b.subarray(0, LONGEST * 4)).slice(0, LONGEST).replace(/\s+/g, ' ').replace(/[\p{C}\uFFFD]/gu, '').trim() };
const filled = { type: 2, take: (b) => b.length > 0 };
const one = (fields) => ({ type: 2, fields });
const many = (most, fields) => ({ type: 2, fields, most });

// --- The fields that are read. All others are skipped ---
const PLACE = { 1: ['id', text], 2: ['name', text] };
const GAUGE = { 1: ['current', float], 2: ['max', float] };
const DETAILS = { 1: ['id', text], 2: ['title', text], 3: ['from', text], 4: ['step', one({ 1: ['text', text] })], 5: ['done', whole], 6: ['total', whole], 7: ['endsAt', whole] };
const FRAME = {
  1: ['header', one({ 1: ['sequence', whole], 2: ['time', whole] })],
  3: ['vehicle', one({ 2: ['state', one({
    1: ['name', text], 2: ['model', text], 4: ['type', word('ship', 'ground', 'gravlev', 'boat')],
    8: ['flight', one({ 1: ['state', one({ 1: ['landed', yes] })], 3: ['tanks', one({ 2: ['fuel', float], 3: ['jumpFuel', float] })] })],
    13: ['travel', one({ 1: ['state', word('off', 'idle', 'aligning', 'traveling', 'cooldown')], 4: ['to', one(PLACE)], 5: ['seconds', float] })],
  })] })],
  5: ['events', one({ 1: ['list', many(EVENTS, { 1: ['type', word('spawn', 'dead', 'seat', 'unseat', 'respawn', 'down')] })] })],
  6: ['actor', one({ 1: ['vitals', one({ 3: ['food', one(GAUGE)], 4: ['water', one(GAUGE)] })], 2: ['state', one({
    1: ['motion', word('foot', 'eva', 'seat')], 2: ['role', word('pilot', 'gunner', 'crew')], 4: ['money', whole],
    6: ['place', one({ 1: ['path', many(PLACES, PLACE)], 2: ['law', one(PLACE)] })],
    7: ['job', one({ 1: ['revision', whole], 2: ['details', one(DETAILS)] })],
    8: ['crime', whole], 9: ['named', filled],
  })] })],
  9: ['game', one({ 1: ['state', word('menu', 'loading', 'playing')], 3: ['mode', text] })],
};

/** The fields of a message under their names, only those that are there. `end` is always where the message that is being read stops, and nothing is read past it. */
function parse(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let at = 0;

  /** Seven bits in each byte, the lowest first. Past 2^53 it is not exact any more, and far too large either way. */
  function number(end) {
    let n = 0;
    for (let i = 0; i < 10; i++) {
      if (at >= end) throw bad('it is cut off');
      const byte = bytes[at++];
      if (i === 9 && byte > 1) break; // more than 64 bits
      n += (byte & 0x7f) * 2 ** (7 * i);
      if (byte < 0x80) return n;
    }
    throw bad('a number is too long');
  }
  /** Goes past the next `n` bytes and says where they were. */
  function pass(n, end) {
    if (n > end - at) throw bad('it is cut off');
    at += n;
    return at - n;
  }
  function tag(end) {
    const n = number(end);
    if (n < 8 || n > 0xffffffff) throw bad('no field has this number');
    return [Math.floor(n / 8), n % 8];
  }
  function skip(no, type, end, deep = 0) {
    if (type === 0) number(end);
    else if (type === 1) pass(8, end);
    else if (type === 2) pass(number(end), end);
    else if (type === 5) pass(4, end);
    else if (type === 3 && deep < DEEP) group(no, end, deep + 1);
    else throw bad('nothing is written like this');
  }
  /** An old way to write a message: its fields, up to a mark with the same number. */
  function group(no, end, deep) {
    for (;;) {
      const [n, type] = tag(end);
      if (type !== 4) skip(n, type, end, deep);
      else if (n === no) return;
      else throw bad('a group ends as another one');
    }
  }
  /** What comes again counts as it came last, but lists grow, and a message is added to the one before. */
  function message(fields, end, into = {}) {
    while (at < end) {
      const [no, type] = tag(end);
      if (!fields[no]) { skip(no, type, end); continue; }
      const [key, kind] = fields[no];
      if (type !== kind.type) throw bad('a field is not what it was'); // to take it as missing would be a wrong fact
      if (type === 0) into[key] = kind.take(number(end));
      else if (type === 5) into[key] = kind.take(view.getFloat32(pass(4, end), true));
      else {
        const from = pass(number(end), end);
        const to = at;
        if (kind.take) { into[key] = kind.take(bytes.subarray(from, to)); continue; }
        const list = kind.most ? into[key] ??= [] : null;
        if (list && list.length === kind.most) continue;
        at = from;
        if (list) list.push(message(kind.fields, to)); else into[key] = message(kind.fields, to, into[key]);
      }
    }
    return into;
  }
  return message(FRAME, bytes.length);
}

// --- What the helper makes of them. A number that is left out is 0 for the game, one that doesn't fit is null ---
const given = (x, shape) => (x ? shape(x) : null);
const within = (x) => (x === null ? null : Math.min(1, Math.max(0, x)));
const share = ({ current = 0, max = 0 } = {}) => (current !== null && max > 0 ? within(current / max) : null);
const place = ({ id = '', name = '' }) => ({ id, name });
const where = ({ path = [], law }) => ({ path: path.map(place), law: given(law, place) });
const details = ({ id = '', title = '', from = '', step, done = 0, total = 0, endsAt = null }) => ({ id, title, from, step: step?.text || null, done, total, endsAt });
const job = ({ revision = 0, details: d }) => ({ revision, details: given(d, details) });
const actor = ({ motion = '', role = '', money = 0, crime = 0, named = false, place: at, job: tracked }, { food, water } = {}) => ({
  named, motion, role, money, crime, food: share(food), water: share(water), place: given(at, where), job: given(tracked, job),
});
const travel = ({ state = '', to, seconds = null }) => ({ state, to: given(to, place), seconds });
function vehicle({ name = '', model = '', type = '', flight = {}, travel: trip }) {
  const { landed = false } = flight.state ?? { landed: null };
  const { fuel = 0, jumpFuel = null } = flight.tanks ?? { fuel: null };
  return { name, model, type, landed, fuel: within(fuel), jumpFuel: within(jumpFuel), travel: given(trip, travel) };
}

/** One frame of the game as a plain object. Throws when it makes no sense. */
function readFrame(bytes) {
  if (bytes.length > LIMIT) throw bad('it is too large');
  const got = parse(bytes);
  const { sequence = 0, time = 0 } = got.header ?? {};
  const { state = '', mode = '' } = got.game ?? {};
  return {
    header: { sequence, time }, game: { state, mode },
    actor: given(got.actor?.state, (s) => actor(s, got.actor.vitals)),
    vehicle: given(got.vehicle?.state, vehicle),
    events: (got.events?.list ?? []).map((e) => e.type).filter(Boolean),
  };
}

module.exports = { readFrame, LIMIT };
