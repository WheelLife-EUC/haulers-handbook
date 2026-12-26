'use strict';
// A stand-in for the game: its telemetry service on a free port of this computer, as the official notes describe it. Tests talk to this one, never to the real game.
const http2 = require('node:http2');

const PATH = '/sc.game.telemetry.v1.GameTelemetryService/TelemetryStream';
const BURST = 5; // this many wrong passphrases
const SECOND = 1000; // within this time, and as long nobody gets in any more
const NONE = Buffer.alloc(0);

// --- Writing a frame, by the field numbers in types.proto and api.proto ---
function varint(n) {
  const out = [];
  let left = BigInt.asUintN(64, BigInt(n)); // a number below zero takes ten bytes that way, as in the real thing
  do { out.push(Number(left & 0x7fn) | (left > 0x7fn ? 0x80 : 0)); left >>= 7n; } while (left);
  return Buffer.from(out);
}
const tag = (no, type) => varint(no * 8 + type);
const bytes = (no, body) => Buffer.concat([tag(no, 2), varint(body.length), body]);
const float = (no, x) => { const four = Buffer.alloc(4); four.writeFloatLE(x); return Buffer.concat([tag(no, 5), four]); };
// Zeros and empty text are left out. `part` and the two above are always written, for what is optional and still there.
const whole = (no, n) => (n ? Buffer.concat([tag(no, 0), varint(n)]) : NONE);
const text = (no, s) => (s ? bytes(no, Buffer.from(s)) : NONE);
const real = (no, x) => (x ? float(no, x) : NONE);
const part = (no, ...fields) => bytes(no, Buffer.concat(fields));
const maybe = (x, write) => (x == null ? NONE : write(x));

/** The number of a word. A plain number goes through as it is, for what a later game may say. */
function word(names, name = '') {
  const n = typeof name === 'number' ? name : names.indexOf(name);
  if (n < 0) throw new Error(`The game has no word "${name}"`);
  return n;
}
const STATE = ['', 'menu', 'loading', 'playing'];
const MOTION = ['', 'foot', 'eva', 'seat'];
const ROLE = ['', 'pilot', 'gunner', 'crew'];
const TYPE = ['', 'ship', 'ground', 'gravlev', 'boat'];
const TRAVEL = ['', 'off', 'idle', 'aligning', 'traveling', 'cooldown'];
const EVENT = ['', 'spawn', 'dead', 'seat', 'unseat', 'respawn', 'down'];

const place = (no) => ({ id, name }) => part(no, text(1, id), text(2, name));
const gauge = (no) => (share) => part(no, real(1, share * 100), real(2, 100));
const objective = (s) => part(4, text(1, s));
const details = (d) => part(2, text(1, d.id), text(2, d.title), text(3, d.from), maybe(d.step, objective), whole(5, d.done), whole(6, d.total), maybe(d.endsAt, (ms) => Buffer.concat([tag(7, 0), varint(ms)])));
const actor = (a, player) => part(6,
  part(1, maybe(a.food, gauge(3)), maybe(a.water, gauge(4))),
  part(2,
    whole(1, word(MOTION, a.motion)), whole(2, word(ROLE, a.role)), whole(4, a.money),
    maybe(a.place, (p) => part(6, ...(p.path ?? []).map(place(1)), maybe(p.law, place(2)), whole(3, p.safe ? 1 : 0))),
    maybe(a.job, (j) => part(7, whole(1, j.revision), maybe(j.details, details))),
    whole(8, a.crime), text(9, a.named === false ? '' : player)));
const flight = (v) => part(8,
  maybe(v.landed, (on) => part(1, whole(1, on ? 1 : 0))),
  v.fuel == null && v.jumpFuel == null ? NONE : part(3, real(2, v.fuel), maybe(v.jumpFuel, (x) => float(3, x))));
const vehicle = (v) => part(3, part(2,
  text(1, v.name), text(2, v.model), whole(4, word(TYPE, v.type)), flight(v),
  maybe(v.travel, (t) => part(13, whole(1, word(TRAVEL, t.state)), maybe(t.to, place(4)), maybe(t.seconds, (s) => float(5, s))))));

/**
 * The bytes of one TelemetryStreamResponse, from the shape that `readFrame` gives back. Every part can be missing, and what is missing is not sent.
 * `player` is the player's name. It goes with every `actor`, unless that has `named: false`.
 */
function frame({ header, game, actor: a, vehicle: v, events, player = 'Somebody' } = {}) {
  return Buffer.concat([
    maybe(header, (h) => part(1, whole(1, h.sequence), whole(2, h.time))),
    maybe(v, vehicle),
    events?.length ? part(5, ...events.map((e) => part(1, whole(1, word(EVENT, e))))) : NONE,
    maybe(a, () => actor(a, player)),
    maybe(game, (g) => part(9, whole(1, word(STATE, g.state)), whole(2, g.menu ? 1 : 0), text(3, g.mode))),
  ]);
}

// --- The service ---
/** A message as it goes over the line: not compressed, its length, then the message. */
function wrap(message) {
  const head = Buffer.alloc(5);
  head.writeUInt32BE(message.length, 1);
  return Buffer.concat([head, message]);
}

/**
 * Starts the service. `unset`: the player hasn't made a passphrase yet. `silent`: it says nothing at all before the first frame, as a game in its main menu may.
 * - `asked`: every call that came in, as { path, length, right }: the length of its message, which is 0 for an empty one, and whether the passphrase was right.
 * - `open`: how many streams are open now. `lines()`: how many connections.
 * - `send(what)`: a frame to every open stream. A header that is missing is filled in: the next number, and the time now.
 * - `sendBytes(buffer)`: these bytes as they are, so without the five in front of a message.
 * - `status(code)`: ends the open streams with it. `cut()`: the connections break. `regenerate(passphrase)`: the player makes a new one.
 */
async function standIn({ passphrase = 'made up', port = 0, unset = false, silent = false } = {}) {
  const asked = [];
  const streams = new Set();
  const sockets = new Set();
  let wrong = []; // when the latest wrong ones came
  let shut = -Infinity; // nobody gets in before this
  let sequence = 0;

  const HEAD = { ':status': 200, 'content-type': 'application/grpc' };
  const begin = (stream) => { if (!stream.headersSent) stream.respond(HEAD, { waitForTrailers: true }); };
  /** Ends a call. Without an answer so far the status stands in the head, as in the real thing. */
  function end(stream, code) {
    streams.delete(stream);
    if (!stream.headersSent) return stream.respond({ ...HEAD, 'grpc-status': code, 'grpc-message': 'made up' }, { endStream: true });
    stream.on('wantTrailers', () => stream.sendTrailers({ 'grpc-status': code }));
    stream.end();
  }
  /** Status 0 lets the call in. */
  function check({ path, right, length }) {
    const now = performance.now();
    if (path !== PATH) return 12;
    if (unset) return 14;
    if (now < shut) return 8;
    if (!right) {
      wrong = [...wrong.filter((at) => now - at < SECOND), now];
      if (wrong.length >= BURST) shut = now + SECOND;
      return 16;
    }
    return Number.isNaN(length) ? 13 : 0;
  }

  const server = http2.createServer();
  server.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  server.on('stream', (stream, headers) => {
    const call = { path: headers[':path'], length: NaN, right: headers.authorization === `Bearer ${passphrase}` };
    const body = [];
    asked.push(call);
    stream.on('error', () => {}); // the other side may leave at any moment
    stream.on('data', (d) => body.push(d));
    stream.on('end', () => {
      if (stream.destroyed) return;
      if (headers[':method'] !== 'POST' || headers['content-type'] !== 'application/grpc' || headers.te !== 'trailers') return stream.respond({ ':status': 415 }, { endStream: true });
      const all = Buffer.concat(body);
      if (all.length >= 5 && all[0] === 0 && all.readUInt32BE(1) === all.length - 5) call.length = all.length - 5;
      const code = check(call);
      if (code) return end(stream, code);
      streams.add(stream);
      stream.on('close', () => streams.delete(stream));
      if (!silent) begin(stream);
    });
  });
  await new Promise((resolve, reject) => { server.on('error', reject); server.listen(port, '127.0.0.1', resolve); });

  const sendBytes = (buffer) => { for (const s of streams) { begin(s); s.write(buffer); } };
  const cut = () => { for (const s of sockets) s.resetAndDestroy(); };
  const status = (code) => { for (const s of [...streams]) end(s, code); };
  return {
    port: server.address().port, asked, sendBytes, cut, status,
    get open() { return streams.size; },
    lines: () => sockets.size,
    send: (what = {}) => sendBytes(wrap(frame({ ...what, header: { sequence: ++sequence, time: Date.now(), ...what.header } }))),
    regenerate(next) { passphrase = next; unset = false; status(16); },
    close: () => new Promise((resolve) => { server.close(resolve); cut(); }),
  };
}

module.exports = { standIn, frame };
