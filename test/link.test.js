'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const http2 = require('node:http2');
const net = require('node:net');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { createLink } = require('../src/game/link');
const { readFrame, LIMIT } = require('../src/game/wire');
const { standIn, frame } = require('./game.cjs');

const STREAM = '/sc.game.telemetry.v1.GameTelemetryService/TelemetryStream';
const KEY = 'made up';
/** Short waits between two tries. The others are for trouble only, and so long that one that is left behind is noticed. */
const QUICK = { answer: 60000, quiet: 60000, first: 10, most: 40, odd: 60, held: 60000, gap: 0 };
const GRPC = { ':status': 200, 'content-type': 'application/grpc' };
const FULL = {
  header: { sequence: 812, time: 1766512345678 }, game: { state: 'playing', mode: 'SC_Default' },
  actor: {
    named: true, motion: 'seat', role: 'pilot', money: 214500, crime: 1, food: 0.82, water: 0.4,
    place: { path: [{ id: 'a', name: 'Stanton' }, { id: 'b', name: 'ArcCorp' }], law: { id: 'c', name: 'ArcCorp' } },
    job: { revision: 7, details: { id: 'd', title: 'Small haul', from: 'Covalex', step: 'Deliver 3/5', done: 2, total: 5, endsAt: 1766514445678 } },
  },
  vehicle: { name: 'Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed: false, fuel: 0.9, jumpFuel: 0.4, travel: { state: 'traveling', to: { id: 'e', name: 'microTech' }, seconds: 95.5 } },
  events: ['seat'],
};
/** A message as it goes over the line. Its length and the mark for "compressed" can be lies. */
const packed = (message, length = message.length, compressed = 0) => { const head = Buffer.alloc(5); head[0] = compressed; head.writeUInt32BE(length, 1); return Buffer.concat([head, message]); };
const BYTES = packed(frame(FULL));
const JUNK = packed(Buffer.from([0xff])); // the line is fine, but what is in it makes no sense
const tick = () => new Promise(setImmediate);

const games = []; // every stand-in of this file, for the last test
const told = []; // and everything a link has ever told
async function start(t, options) {
  const game = await standIn(options);
  games.push(game);
  t.after(() => game.close());
  return game;
}

/** Waits for something, but not for ever. */
async function until(check, what = String(check)) {
  for (const end = performance.now() + 15000; !check(); await sleep(1)) if (performance.now() > end) throw new Error(`Never happened: ${what}`);
}
/** A link to a stand-in, both gone when the test is over. `at` can be changed while it runs. With `timing: null` it keeps its own waiting times. */
async function setup(t, { game: options = {}, key = KEY, port, timing, onFrame = () => {}, ...more } = {}) {
  const game = options && await start(t, options);
  const states = [];
  const frames = [];
  const at = { port: port ?? game?.port, key };
  const link = createLink({
    port: () => at.port, key: () => at.key, random: () => 0.5, timing: timing === null ? undefined : { ...QUICK, ...timing },
    onFrame: (f) => { frames.push(f); told.push(JSON.stringify(f)); onFrame(f); }, onState: (s) => { states.push(s); told.push(s); }, ...more,
  });
  t.after(() => link.stop());
  const said = (name) => until(() => link.state() === name, `the state ${name}, after ${states}`);
  /** On both sides: the other one may still wait for the last thing said. */
  const up = async () => { await until(() => game.open === 1 && game.lines() === 1); await said('open'); };
  return { game, link, states, frames, at, said, up };
}
/** Some other program on a port of its own. Gives its port. */
async function other(t, server) {
  const sockets = new Set();
  server.on('connection', (s) => { sockets.add(s); s.on('error', () => {}); s.on('close', () => sockets.delete(s)); });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  t.after(() => new Promise((r) => { server.close(r); for (const s of sockets) s.destroy(); }));
  return server.address().port;
}
/** A program that speaks the right language and answers every call in this way. */
const answers = (t, answer) => other(t, http2.createServer().on('stream', (stream, headers) => { stream.on('error', () => {}); stream.resume(); stream.on('end', () => answer(stream, headers)); }));
/** One that doesn't. */
const greets = (t, greet) => other(t, net.createServer((s) => { s.resume(); greet(s); }));
/** A port where nobody listens. */
async function nobody() { const game = await standIn(); await game.close(); return game.port; }

/** Nothing may keep a program from ending: no waiting time and no connection. The stand-in only listens. */
const clean = () => until(() => !process.getActiveResourcesInfo().some((x) => /Timeout|TCPSocket|TCPConnect/.test(x)), 'nothing is left behind');
/** Writes down every waiting time the link asks for, and makes it shorter. */
function clock(t, times) {
  const real = globalThis.setTimeout;
  const waits = [];
  const mocked = t.mock.method(globalThis, 'setTimeout', (fn, ms, ...a) => { waits.push(Math.round(ms)); return real(fn, ms / times, ...a); });
  return Object.assign(waits, { stop: () => mocked.mock.restore() });
}
/** Whenever the link calls, the call before has to be gone. */
function alone(t) {
  const sockets = [];
  const { connect } = net;
  t.mock.method(net, 'connect', (...a) => { assert.ok(sockets.every((s) => s.destroyed), 'there are two at a time'); sockets.push(connect(...a)); return sockets.at(-1); });
  return sockets;
}

// --- When all is well ---
test('it calls the game, takes its frames in order, and leaves nothing behind', async (t) => {
  const { game, link, states, frames, up } = await setup(t);
  assert.equal(link.state(), 'off');
  link.start();
  assert.equal(link.state(), 'calling');
  await up();
  game.send(FULL);
  for (let i = 0; i < 50; i++) game.send({ header: { sequence: 1000 + i, time: 5 }, events: ['down'] });
  await until(() => frames.length === 51);
  assert.deepEqual(frames[0], FULL);
  assert.deepEqual(frames.slice(1).map((f) => f.header.sequence), Array.from({ length: 50 }, (_, i) => 1000 + i));
  link.stop();
  await clean();
  game.send(FULL);
  await sleep(20);
  assert.deepEqual([states, frames.length, game.open, game.lines()], [['calling', 'open', 'off'], 51, 0, 0]);
});
test('it asks in the way the game expects', async (t) => {
  let asked;
  const port = await answers(t, (stream, headers) => { asked = headers; stream.respond(GRPC); });
  const { link, said } = await setup(t, { game: null, port });
  link.start();
  await said('open');
  assert.deepEqual(Object.fromEntries(Object.entries(asked)), {
    ':method': 'POST', ':path': STREAM, ':scheme': 'http', ':authority': `127.0.0.1:${port}`, 'content-type': 'application/grpc', te: 'trailers', 'user-agent': 'HaulersHandbook/1.0', authorization: `Bearer ${KEY}`,
  });
  assert.deepEqual(asked[http2.sensitiveHeaders], ['authorization'], 'marked as a secret, as the official client does. Node does that by itself');
});
test('a game in its main menu may say nothing at all: after a second and a half that is an open line', async (t) => {
  const waits = clock(t, 10);
  const { game, link, frames, states, up } = await setup(t, { game: { silent: true }, timing: null });
  link.start();
  await until(() => game.open === 1);
  assert.equal(link.state(), 'calling');
  await up();
  await sleep(50);
  game.send(FULL);
  await until(() => frames.length === 1);
  assert.deepEqual([frames, states, game.asked.length, [...waits]], [[FULL], ['calling', 'open'], 1, [5000, 1500]]);
});
test('a second start changes nothing', async (t) => {
  const { game, link, states, up } = await setup(t);
  link.start();
  link.start();
  await up();
  link.start();
  await sleep(30);
  assert.deepEqual([states, game.asked.length, game.lines()], [['calling', 'open'], 1, 1]);
});

// --- However the network cuts it ---
test('a frame with everything in it arrives whole, wherever it is cut', async (t) => {
  const { game, link, frames, up } = await setup(t);
  link.start();
  await up();
  for (let i = 1; i < BYTES.length; i++) for (const part of [BYTES.subarray(0, i), BYTES.subarray(i)]) { game.sendBytes(part); await tick(); } // one after the other, or they would travel together
  for (const b of BYTES) { game.sendBytes(Buffer.from([b])); await tick(); }
  await until(() => frames.length === BYTES.length);
  for (const f of frames) assert.deepEqual(f, FULL);
  frames.length = 0;
  const empty = packed(Buffer.alloc(0));
  game.sendBytes(Buffer.concat([BYTES, empty, BYTES, BYTES.subarray(0, 9)]));
  await until(() => frames.length === 3);
  game.sendBytes(Buffer.concat([BYTES.subarray(9), empty]));
  await until(() => frames.length === 5, 'an empty one does not wait for the next');
  const nothing = readFrame(Buffer.alloc(0));
  assert.deepEqual([frames, link.state()], [[FULL, nothing, FULL, FULL, nothing], 'open']);
});
test('the last frames before the end are not lost', async (t) => {
  const port = await answers(t, (stream) => { stream.respond(GRPC, { waitForTrailers: true }); stream.on('wantTrailers', () => stream.sendTrailers({ 'grpc-status': '16' })); stream.end(Buffer.concat([BYTES, BYTES, BYTES])); });
  const { link, frames, states, said } = await setup(t, { game: null, port });
  link.start();
  await said('wrong');
  assert.deepEqual([states, frames], [['calling', 'open', 'wrong'], [FULL, FULL, FULL]]);
});
test('the largest frame there may be is read', async (t) => {
  const { game, link, frames, up } = await setup(t);
  link.start();
  await up();
  const known = frame(FULL);
  const rest = LIMIT - known.length - 5;
  const largest = Buffer.concat([known, Buffer.from([0xa2, 0x06, 0x80 | (rest & 0x7f), 0x80 | ((rest >> 7) & 0x7f), rest >> 14]), Buffer.alloc(rest)]); // filled up with a field nobody knows
  assert.equal(largest.length, LIMIT);
  game.sendBytes(packed(largest));
  await until(() => frames.length === 1);
  assert.deepEqual(frames, [FULL]);
});

// --- Every other state ---
test('without a passphrase nobody is called', async (t) => {
  const { game, link, states, at, up } = await setup(t, { key: '' });
  link.start();
  assert.deepEqual(states, ['key']);
  await clean();
  await sleep(30);
  assert.equal(game.asked.length + game.lines(), 0);
  at.key = KEY;
  link.retry();
  await up();
  assert.deepEqual(states, ['key', 'calling', 'open']);
  at.key = null;
  game.cut(); // the next try comes by itself and finds nothing to try with
  await until(() => states.length === 5);
  assert.deepEqual(states.slice(3), ['away', 'key']);
});
test('nobody listens: it says so, and tries again until the game is there', async (t) => {
  const port = await nobody();
  const { link, states, said } = await setup(t, { game: null, port });
  link.start();
  await said('away');
  await sleep(60);
  assert.deepEqual(states, ['calling', 'away'], 'what is said stays while it tries');
  await start(t, { port });
  await said('open');
  assert.deepEqual(states, ['calling', 'away', 'open']);
});
test('the waiting times double from 1 second up to 30, each a fifth more or less', async (t) => {
  const port = await nobody();
  for (const [random, by] of [[0.5, 1], [0, 0.8], [1, 1.2]]) {
    const waits = clock(t, 2000);
    const { link } = await setup(t, { game: null, port, timing: null, random: () => random });
    const between = () => waits.filter((ms) => ms !== 5000);
    link.start();
    await until(() => between().length >= 8);
    link.stop();
    waits.stop();
    assert.deepEqual(between().slice(0, 8), [1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000].map((ms) => ms * by));
  }
});
test('while the game is in front it is looked for every few seconds', async (t) => {
  const port = await nobody();
  const waits = clock(t, 2000);
  let near = true;
  const { link } = await setup(t, { game: null, port, timing: null, near: () => near });
  const between = () => waits.filter((ms) => ms !== 5000);
  link.start();
  await until(() => between().length >= 5);
  assert.deepEqual(between().slice(0, 5), [1000, 2000, 4000, 4000, 4000]);
  near = false;
  await until(() => between().includes(30000));
  link.stop();
});
test('a hint that the game has just come up brings the next try forward, without a word', async (t) => {
  const port = await nobody();
  const { link, states, said } = await setup(t, { game: null, port, timing: { first: 60000, most: 60000 } });
  link.hurry();
  assert.equal(link.state(), 'off', 'nobody is called before the start');
  link.start();
  await said('away');
  const game = await start(t, { port });
  await sleep(60);
  assert.equal(link.state(), 'away', 'by itself it would wait for a minute');
  alone(t);
  link.hurry();
  link.hurry();
  await said('open');
  link.hurry();
  await sleep(60);
  assert.deepEqual([states, game.asked.length], [['calling', 'away', 'open'], 1], 'a line that is open stays');
});
test('a passphrase that was turned down is not tried again because of a hint', async (t) => {
  const { game, link, said } = await setup(t, { game: { passphrase: 'another one' } });
  link.start();
  await said('wrong');
  link.hurry();
  await sleep(60);
  assert.deepEqual([link.state(), game.asked.length], ['wrong', 1]);
});
test('a line that held for a second starts the waiting times over, one that did not does not', async (t) => {
  const waits = clock(t, 5);
  const { game, link, said, up } = await setup(t, { timing: null });
  link.start();
  for (const hold of [0, 0, 1100, 0]) { await up(); await sleep(hold); game.cut(); await said('away'); }
  link.stop();
  assert.deepEqual(waits.filter((ms) => ms !== 5000 && ms !== 1500), [1000, 2000, 1000, 2000]);
});
test('something that takes the call and says nothing is away after 5 seconds, and gets no passphrase', async (t) => {
  const got = [];
  const port = await greets(t, (s) => s.on('data', (d) => got.push(d)));
  const waits = clock(t, 50);
  const { link, states, said } = await setup(t, { game: null, port, timing: null });
  link.start();
  await said('away');
  link.stop();
  assert.deepEqual([states, [...waits]], [['calling', 'away', 'off'], [5000, 1000]], 'silence like that is no open line');
  const bytes = Buffer.concat(got).subarray('PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n'.length);
  const kinds = [];
  for (let at = 0; at < bytes.length; at += 9 + bytes.readUIntBE(at, 3)) kinds.push(bytes[at + 3]);
  assert.ok(kinds.length && !kinds.includes(1), `no headers went out, only these kinds: ${kinds}`);
});
test('a line that is cut is taken up again', async (t) => {
  const { game, link, states, frames, said, up } = await setup(t);
  link.start();
  for (let i = 1; i <= 3; i++) {
    await up();
    game.send({ header: { sequence: i } });
    await until(() => frames.length === i);
    game.cut();
    await said('away');
  }
  await up();
  assert.deepEqual(states, ['calling', 'open', 'away', 'open', 'away', 'open', 'away', 'open']);
  assert.equal(game.asked.length, 4);
});
test('any other end of the stream counts as cut', async (t) => {
  const { game, link, said, up } = await setup(t);
  link.start();
  for (const code of [0, 1, 2, 4, 7, 13, 15]) { await up(); game.status(code); await said('away'); }
  const ends = {
    'all is well, but it is over': (s) => s.respond({ ...GRPC, 'grpc-status': '0' }, { endStream: true }),
    'no status': (s) => { s.respond(GRPC); s.end(); },
    'a status that is no number': (s) => s.respond({ ...GRPC, 'grpc-status': 'gone' }, { endStream: true }),
    'broken off before the answer': (s) => s.close(http2.constants.NGHTTP2_REFUSED_STREAM),
    'broken off after it': (s) => { s.respond(GRPC); setImmediate(() => s.close(http2.constants.NGHTTP2_INTERNAL_ERROR)); },
    'a goodbye': (s) => { s.respond(GRPC); s.session.goaway(0); setImmediate(() => s.end()); },
    'an angry goodbye': (s) => s.session.goaway(http2.constants.NGHTTP2_ENHANCE_YOUR_CALM),
    'hung up': (s) => s.session.destroy(),
  };
  for (const [name, end] of Object.entries(ends)) {
    const one = await setup(t, { game: null, port: await answers(t, end), timing: { first: 60000 } });
    one.link.start();
    await until(() => one.states.at(-1) === 'away', `${name}: ${one.states}`);
  }
});
test('a wrong passphrase is tried once, and not again before the player does something', async (t) => {
  const { game, link, states, at, said, up } = await setup(t, { key: 'not it' });
  link.start();
  await said('wrong');
  await clean();
  await sleep(50);
  assert.deepEqual([states, game.asked.length], [['calling', 'wrong'], 1]);
  at.key = KEY;
  link.retry();
  assert.equal(link.state(), 'calling');
  await up();
  assert.deepEqual(game.asked.map((a) => a.right), [false, true]);
});
test('after a wrong passphrase the next try waits for the rest of a second, because the game may have shut its door', async (t) => {
  const waits = clock(t, 1);
  const { link, at, said, up } = await setup(t, { key: 'not it', timing: null });
  link.start();
  await said('wrong');
  const turned = performance.now();
  at.key = KEY;
  waits.length = 0;
  link.retry();
  link.stop();
  link.start(); // no way around it
  assert.equal(link.state(), 'calling');
  assert.ok(waits.length === 2 && waits.every((ms) => ms > 500 && ms <= 1000), `it waits ${waits} ms`);
  await up();
  assert.ok(performance.now() - turned >= 990);
  waits.length = 0;
  link.retry();
  assert.deepEqual([...waits], [5000], 'later ones call at once');
});
test('a new passphrase in the game closes the line and is asked for', async (t) => {
  const { game, link, states, at, said, up } = await setup(t);
  link.start();
  await up();
  game.regenerate('another one');
  await said('wrong');
  await sleep(50);
  assert.equal(game.asked.length, 1);
  at.key = 'another one';
  link.retry();
  await up();
  assert.deepEqual(states, ['calling', 'open', 'wrong', 'calling', 'open']);
});
test('a game without a passphrase is asked again like one that is away, until it has one', async (t) => {
  const waits = clock(t, 1);
  const { game, link, states, said, up } = await setup(t, { game: { unset: true } });
  link.start();
  await said('unset');
  await until(() => game.asked.length > 4);
  assert.deepEqual([states, waits.filter((ms) => ms !== 60000).slice(0, 4)], [['calling', 'unset'], [10, 20, 40, 40]]);
  game.regenerate(KEY);
  await up();
  assert.deepEqual(states, ['calling', 'unset', 'open']);
});
test('when somebody else has tried too many wrong ones, it waits without a word', async (t) => {
  const { game, link, states, said, up } = await setup(t);
  const thieves = await Promise.all(Array.from({ length: 5 }, () => setup(t, { game: null, port: game.port, key: 'guess' })));
  for (const thief of thieves) thief.link.start();
  for (const thief of thieves) await thief.said('wrong');
  link.start();
  await until(() => game.asked.length > 7);
  assert.deepEqual(states, ['calling'], 'the passphrase is right, so nothing is said against it');
  await up();
  assert.deepEqual(states, ['calling', 'open']);
  game.status(8);
  await said('away');
});
test('another program on the port is odd, and asked again after 5 minutes', async (t) => {
  const says = (more) => answers(t, (stream) => stream.respond({ ...GRPC, ...more }, { endStream: true }));
  const programs = {
    'a page': await answers(t, (stream) => { stream.respond({ ':status': 200, 'content-type': 'text/html' }); stream.end('<!DOCTYPE html>'); }),
    'not found': await says({ ':status': 404 }), 'another kind of answer': await says({ 'content-type': 'application/grpc-web' }), 'no kind': await answers(t, (stream) => stream.respond({ ':status': 200 }, { endStream: true })),
    'a service without this call': await says({ 'grpc-status': '12' }), 'and one that says so late': await answers(t, (stream) => { stream.respond(GRPC, { waitForTrailers: true }); stream.on('wantTrailers', () => stream.sendTrailers({ 'grpc-status': '12' })); stream.end(); }),
    'an old web server': await other(t, http.createServer((_, res) => res.end('hi'))),
    'a greeting': await greets(t, (s) => s.write('SSH-2.0-OpenSSH_9.5\r\n')), 'a short greeting': await greets(t, (s) => s.write('220\r\n')), 'one for safe lines only': await greets(t, (s) => s.end(Buffer.from([21, 3, 1, 0, 2, 2, 70]))),
  };
  const waits = clock(t, 4);
  await Promise.all(Object.entries(programs).map(async ([name, port]) => {
    const { link, states } = await setup(t, { game: null, port, timing: null });
    link.start();
    await until(() => states.at(-1) === 'odd', `${name}: ${states}`);
    assert.deepEqual([name, states.filter((s) => s !== 'open')], [name, ['calling', 'odd']]);
  }));
  assert.equal(waits.filter((ms) => ms === 300000).length, Object.keys(programs).length);
});
test('an odd one is tried again after its time, or when the player asks for it', async (t) => {
  const strange = await answers(t, (stream) => stream.respond({ ':status': 404 }, { endStream: true }));
  const { game, link, states, at, said, up } = await setup(t);
  at.port = strange;
  link.start();
  await said('odd');
  at.port = game.port;
  await up();
  assert.deepEqual(states, ['calling', 'odd', 'open'], 'and says nothing while it tries');
  at.port = strange;
  link.retry();
  await said('odd');
  at.port = game.port;
  link.retry();
  await up();
});
test('three frames in a row that make no sense are odd, but one now and then is not', async (t) => {
  const { game, link, states, frames, said, up } = await setup(t, { timing: { odd: 60000 } });
  link.start();
  await up();
  for (let i = 1; i <= 4; i++) { game.sendBytes(Buffer.concat([JUNK, JUNK])); game.send(); await until(() => frames.length === i); }
  assert.deepEqual([states, game.asked.length], [['calling', 'open'], 1]);
  game.sendBytes(Buffer.concat([JUNK, JUNK, JUNK, BYTES]));
  await said('odd');
  await until(() => !game.lines());
  assert.equal(frames.length, 4, 'nothing after that is believed');
  link.retry();
  await up();
  game.sendBytes(Buffer.concat([JUNK, JUNK]));
  game.send();
  await until(() => frames.length === 5);
  assert.equal(link.state(), 'open', 'it counts from the beginning again');
});
test('a frame that is compressed or too large ends the line at once, and the third in a row is odd', async (t) => {
  for (const broken of [packed(frame(FULL), undefined, 1), packed(Buffer.alloc(3), LIMIT + 1), packed(Buffer.alloc(0), 0xffffffff)]) {
    const { game, link, states, frames, said, up } = await setup(t, { timing: { odd: 60000 } });
    link.start();
    for (const state of ['away', 'away', 'odd']) { await up(); game.sendBytes(Buffer.concat([broken, BYTES])); await said(state); }
    assert.deepEqual([states, frames.length, game.asked.length], [['calling', 'open', 'away', 'open', 'away', 'open', 'odd'], 0, 3]);
  }
});
test('every try asks for the port and the passphrase of that moment', async (t) => {
  const { game, link, at, up } = await setup(t);
  const second = await start(t, { passphrase: 'next door' });
  link.start();
  await up();
  Object.assign(at, { port: second.port, key: 'next door' });
  game.cut();
  await until(() => second.open === 1);
  assert.deepEqual([game.asked.length, second.asked.map((a) => a.right)], [1, [true]]);
});

// --- Stop and try again, at any moment ---
const opened = async (x) => { x.link.start(); await until(() => x.game.open === 1); x.game.send(); await x.up(); };
/** Brings a link into each phase there is. From most of them it would go on by itself. */
const PHASES = {
  'in the same moment': (x) => x.link.start(),
  'while it connects': async (x) => { x.link.start(); await tick(); },
  'before the other side has said a word': async (x, t) => { let there = 0; x.at.port = await greets(t, () => { there++; }); x.link.start(); await until(() => there); },
  'when it has asked and nothing came back': async (x) => { x.link.start(); await until(() => x.game.open === 1); },
  'when nobody listens': async (x) => { x.at.port = await nobody(); x.link.start(); await x.said('away'); },
  'when the line is open': opened,
  'in the middle of a frame': async (x) => { await opened(x); x.game.sendBytes(BYTES.subarray(0, 40)); await sleep(20); },
  'after a cut': async (x) => { await opened(x); x.game.cut(); await x.said('away'); },
  'when the passphrase was wrong': async (x) => { x.at.key = 'not it'; x.link.start(); await x.said('wrong'); },
  'without a passphrase': (x) => { x.at.key = ''; x.link.start(); },
  'when the answers are odd': async (x) => { await opened(x); x.game.sendBytes(Buffer.concat([JUNK, JUNK, JUNK])); await x.said('odd'); },
};
for (const [name, bring] of Object.entries(PHASES)) {
  /** In that phase, with a game that is ready to answer the next call. */
  const reach = async (t) => {
    const x = await setup(t, { game: { silent: true }, timing: { first: 30, odd: 30 } });
    const sockets = alone(t);
    await bring(x, t);
    Object.assign(x.at, { port: x.game.port, key: KEY });
    return { ...x, sockets };
  };
  test(`stop ${name}: nothing is left, and nothing comes after`, async (t) => {
    const { game, link, states, frames, sockets, up } = await reach(t);
    link.stop();
    assert.equal(link.state(), 'off');
    const before = [states.length, frames.length, sockets.length];
    await clean();
    link.retry(); // only a link that was started can try again
    link.stop();
    await sleep(60);
    assert.deepEqual([link.state(), states.length, frames.length, sockets.length, game.lines()], ['off', ...before, 0]);
    link.start();
    await until(() => game.open === 1);
    game.send(FULL);
    await up();
    await until(() => frames.length > before[1]);
    assert.deepEqual(frames.slice(before[1]), [FULL], 'it can be started again');
  });
  test(`try again ${name}: there is one line, and it works`, async (t) => {
    const { game, link, frames, sockets } = await reach(t);
    const [had, calls, asked] = [frames.length, sockets.length, game.asked.length];
    link.retry();
    assert.equal(link.state(), 'calling');
    await until(() => game.asked.length > asked && game.open === 1 && game.lines() === 1); // the new one, not the old one that the game has not yet seen go
    await sleep(60); // whatever was still waiting would come now
    game.send(FULL);
    await until(() => frames.length > had);
    await sleep(20);
    assert.deepEqual([link.state(), frames.slice(had), sockets.length, game.open, game.lines()], ['open', [FULL], calls + 1, 1, 1]);
  });
}
test('a hundred tries in a row leave one line', async (t) => {
  const { game, link, frames, up } = await setup(t);
  const sockets = alone(t);
  link.start();
  for (let i = 0; i < 100; i++) { if (i % 3) await tick(); if (i % 7 === 0) await sleep(2); link.retry(); }
  await up();
  game.send(FULL);
  await until(() => frames.length);
  await sleep(20);
  assert.deepEqual([frames.length, sockets.length, sockets.filter((s) => !s.destroyed).length], [1, 101, 1]);
});
test('whatever happens in whatever order: never two lines, and nothing after a stop', async (t) => {
  let seed = 23;
  const any = (...list) => { seed = (seed * 16807) % 2147483647; return list[seed % list.length]; };
  const sockets = alone(t);
  const others = [await nobody(), await greets(t, () => {}), await greets(t, (s) => s.write('hello'))];
  for (let round = 0; round < 6; round++) {
    let stopped = true;
    const hear = (what) => { assert.ok(!stopped || what === 'off', `${what} after a stop`); if (any(true, false, false, false)) acts[any('stop', 'retry')](); };
    const { game, link, at } = await setup(t, { game: { silent: any(true, false) }, timing: { answer: 40, quiet: any(5, 60000), first: any(0, 8), most: 20, odd: 15, gap: any(0, 5) }, onState: hear, onFrame: () => hear('a frame') });
    const acts = {
      start() { stopped = false; link.start(); }, retry: () => link.retry(),
      stop() { stopped = true; link.stop(); assert.ok(link.state() === 'off' && sockets.every((s) => s.destroyed), 'it is gone at once'); },
      send: () => game.send(), cut: () => game.cut(), status: () => game.status(any(0, 8, 12, 14, 16)), junk: () => game.sendBytes(any(JUNK, BYTES.subarray(0, 40), packed(JUNK, 3, 1))),
      key() { at.key = any(KEY, KEY, KEY, 'not it', ''); }, port() { at.port = any(game.port, game.port, game.port, ...others); },
    };
    for (let i = 0; i < 100; i++) { acts[any('start', 'start', 'retry', 'send', 'send', ...Object.keys(acts))](); await any(tick, () => sleep(2), () => {})(); }
    acts.stop();
  }
  const calls = sockets.length;
  assert.ok(calls > 50, `${calls} calls`);
  await clean();
  await sleep(60);
  assert.equal(sockets.length, calls);
});
test('whoever is told something can stop the link right there', async (t) => {
  const act = { away: (game) => game.cut(), odd: (game) => game.sendBytes(Buffer.concat([JUNK, JUNK, JUNK])), 'a frame': (game) => game.sendBytes(Buffer.concat([BYTES, BYTES, BYTES])) };
  for (const when of ['calling', 'key', 'open', 'wrong', 'unset', 'away', 'odd', 'a frame']) {
    const seen = [];
    const hear = (what) => { seen.push(what); if (what === when) link.stop(); };
    const { game, link } = await setup(t, { game: { unset: when === 'unset' }, key: { wrong: 'not it', key: '' }[when] ?? KEY, onState: hear, onFrame: () => hear('a frame') });
    link.start();
    if (act[when]) { await until(() => game.open === 1); act[when](game); }
    await until(() => seen.includes(when), when);
    await clean();
    await sleep(50);
    assert.deepEqual([seen.slice(-2), seen.filter((s) => s === when).length, link.state()], [[when, 'off'], 1, 'off']);
  }
});

// --- Memory ---
const held = () => { const { arrayBuffers, heapUsed } = process.memoryUsage(); return (arrayBuffers + heapUsed) / 1e6; };
test('frames that come faster than they are read do not pile up', async (t) => {
  const large = packed(Buffer.concat([frame(FULL), Buffer.from([0xa2, 0x06, 0x80, 0x80, 0x02]), Buffer.alloc(32768)]));
  const MANY = 6000;
  const port = await answers(t, (stream) => {
    stream.respond(GRPC);
    let left = MANY;
    const pour = () => { while (left--) if (!stream.write(large)) return stream.once('drain', pour); };
    pour();
  });
  let [got, most] = [0, 0];
  const slow = () => { got++; most = Math.max(most, held()); for (const end = performance.now() + 0.1; performance.now() < end;); };
  const { link } = await setup(t, { game: null, port, onFrame: slow });
  const before = held();
  link.start();
  await until(() => got === MANY);
  // Up to 80 is what earlier tests make Node leave lying around. All frames together would be over 200.
  assert.ok(most - before < 130, `${Math.round(most - before)} MB more, with ${Math.round((large.length * MANY) / 1e6)} MB sent`);
});
test('a frame that never ends takes no more room than a whole one', async (t) => {
  const { game, link, frames, up } = await setup(t);
  link.start();
  await up();
  const before = held();
  game.sendBytes(packed(Buffer.alloc(0), LIMIT));
  for (let i = 0; i < 20000; i++) { game.sendBytes(Buffer.from([0])); if (i % 100 === 0) await tick(); }
  await sleep(100);
  assert.ok(held() - before < 40, `${Math.round(held() - before)} MB more`);
  assert.deepEqual([link.state(), frames.length], ['open', 0]);
});

// --- What must never happen ---
test('the helper knows one address, and none of the calls that act on the game', () => {
  const src = path.join(__dirname, '..', 'src');
  const files = fs.readdirSync(src, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/\.(?:ico|png)$/.test(f.name)).map((f) => path.join(f.parentPath, f.name));
  assert.ok(files.length > 50);
  for (const file of files) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /trigger_?(?:game|able)_?actions?/i, file);
  const link = fs.readFileSync(path.join(src, 'game', 'link.js'), 'utf8');
  assert.deepEqual([link.match(/\d+\.\d+\.\d+\.\d+|localhost|::/g), link.match(/\/sc\.[\w./]+/g)], [['127.0.0.1'], [STREAM]]);
});
test('the notice names every file with something from the official kit in it, and has the line the kit asks for', () => {
  const root = path.join(__dirname, '..');
  const notice = fs.readFileSync(path.join(root, 'src', 'game', 'NOTICE.txt'), 'utf8');
  assert.match(notice, /^This product includes software developed by Cloud Imperium Games\.$/m);
  const files = ['src', 'test'].flatMap((dir) => fs.readdirSync(path.join(root, dir), { recursive: true }).map((name) => `${dir}/${name.replaceAll('\\', '/')}`)).filter((name) => /\.c?js$/.test(name));
  const taken = files.filter((name) => /sc\.game\.telemetry|types\.proto|adapted from the Star Citizen SDK/.test(fs.readFileSync(path.join(root, name), 'utf8')));
  assert.ok(taken.length > 3);
  assert.deepEqual(taken.filter((name) => !notice.includes(name)), []);
});
test('in all of this only one thing was ever asked for, with nothing in it, and no passphrase was ever told', () => {
  const calls = games.flatMap((g) => g.asked);
  assert.deepEqual([...new Set(calls.map((c) => `${c.path} ${c.length}`))], [`${STREAM} 0`], `${calls.length} calls`);
  assert.ok(told.length > 100);
  for (const word of [KEY, 'not it', 'another one', 'guess', 'next door', 'Bearer']) assert.ok(!told.some((x) => x.includes(word)), 'a passphrase or a header came out');
});
