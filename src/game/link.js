'use strict';
const http2 = require('node:http2');
const net = require('node:net');
const { readFrame, LIMIT } = require('./wire');

const HOME = '127.0.0.1'; // this computer. It stands here so that nothing can change it
const STREAM = '/sc.game.telemetry.v1.GameTelemetryService/TelemetryStream'; // the only thing the helper ever asks for
const NOTHING = Buffer.alloc(5); // what it asks with: an empty message, not compressed and no bytes long
const TIMING = {
  answer: 5000, // until the other side has said how it speaks
  quiet: 1500, // after asking. A game in its main menu may not send a frame, so no bad news is good news
  first: 1000, // until the next try, and twice as long each time
  most: 30000,
  near: 4000, // the most while the game is in front
  odd: 300000, // until the next try when it isn't the game that answers
  held: 1000, // a line that held this long starts the waiting times over
  gap: 1000, // after a wrong passphrase. Too many of them, and the game lets nobody in for a second
};
const JITTER = 0.2; // a waiting time is up to this much shorter or longer
const SPOILED = 3; // so many frames in a row that can't be read are another language. One can happen
const [CUT, ODD] = ['cut', 'odd']; // how a call ends when the service itself gives no status

/**
 * One call to the game. It tells once that the line is open, then every message that comes, and once how it ended.
 * After `hangUp()` the connection is gone and nothing more is told.
 */
function call({ port, key, ms, onOpen, onMessage, onJunk, onEnd }) {
  const socket = net.connect({ host: HOME, port });
  const session = http2.connect(`http://${HOME}:${port}`, { createConnection: () => socket, settings: { enablePush: false } });
  let over = false;
  let spoke = false; // has the other side said how it speaks?
  let since = Infinity; // when the line was open
  let timer = setTimeout(lost, ms.answer);

  function hangUp() {
    over = true;
    clearTimeout(timer);
    session.destroy(); // says goodbye
    socket.destroy(); // and is gone at once, so there are never two of them
  }
  function end(how) {
    if (over) return;
    hangUp();
    onEnd(how, performance.now() - since);
  }
  /** One that talks, but not in this language, is another program. */
  function lost() { end(!spoke && socket.bytesRead ? ODD : CUT); }
  function open() {
    clearTimeout(timer);
    if (over || since < Infinity) return;
    since = performance.now();
    onOpen();
  }

  // The network cuts the messages anywhere. Each comes after five bytes: is it compressed, and how long is it.
  const head = Buffer.alloc(5);
  let into = head; // what the next bytes belong to: those five, or the message
  let filled = 0;
  function read(chunk) {
    for (let at = 0; !over;) {
      const n = chunk.copy(into, filled, at);
      at += n;
      filled += n;
      if (filled < into.length) return;
      const full = into;
      filled = 0;
      into = head;
      if (full !== head) onMessage(full);
      else if (head[0] === 0 && head.readUInt32BE(1) <= LIMIT) into = Buffer.allocUnsafe(head.readUInt32BE(1));
      else { onJunk(); end(CUT); } // where the next one starts can't be known any more
    }
  }

  /** Not before the other side has shown that it speaks the language: the passphrase is not for any program that happens to listen there. */
  function ask() {
    if (over) return;
    spoke = true;
    clearTimeout(timer);
    timer = setTimeout(open, ms.quiet);
    const stream = session.request({
      ':method': 'POST', ':path': STREAM, 'content-type': 'application/grpc', te: 'trailers', 'user-agent': 'HaulersHandbook/1.0', authorization: `Bearer ${key}`,
    });
    let status; // comes at the end, or right away when there is nothing else
    stream.on('response', (answer) => {
      if (answer[':status'] !== 200 || !/^application\/grpc(?:[+;]|$)/.test(answer['content-type'])) return end(ODD);
      status = answer['grpc-status'];
      if (status !== undefined) return end(Number(status));
      open();
      stream.on('data', read);
    });
    stream.on('trailers', (tail) => { status = tail['grpc-status']; });
    stream.on('close', () => end(status === undefined ? CUT : Number(status)));
    stream.on('error', () => {}); // "close" follows
    stream.end(NOTHING);
  }
  session.once('remoteSettings', ask);
  session.on('close', lost);
  for (const x of [socket, session]) x.on('error', () => {}); // "close" follows here too
  return { hangUp };
}

/**
 * The line to the game. It only listens. `port` and `key` are asked at every try, `near` tells whether the game is in front, `onFrame` gets each frame, and `onState` is told when the state changes:
 * off, key (there is no passphrase), calling, open, away (nobody there), wrong (the passphrase), unset (the game has none yet) or odd (that is not the game, or not one the helper understands).
 */
function createLink({ port, key, near = () => false, onFrame, onState = () => {}, timing = {}, random = Math.random }) {
  const ms = { ...TIMING, ...timing };
  let state = 'off';
  let line = null; // the call there is now
  let next = null; // the wait for the next one
  let tries = 0; // in a row that came to nothing
  let spoiled = 0; // frames in a row that could not be read
  let refused = -Infinity; // when a passphrase was turned down last

  /** Always the last thing to do, because whoever is told may stop the line. */
  function say(name) {
    if (name === state) return;
    state = name;
    onState(name);
  }
  function hangUp() {
    clearTimeout(next);
    line?.hangUp();
    line = null;
  }
  const later = (wait) => { next = setTimeout(dial, wait); };
  /** A try that comes by itself leaves what was said as it is. */
  function dial(name = state) {
    const word = key();
    if (!word) return say('key');
    const wait = refused + ms.gap - performance.now();
    if (wait > 0) later(wait);
    else line = call({ port: port(), key: word, ms, onOpen: () => say('open'), onMessage: take, onJunk: junk, onEnd: ended });
    say(name);
  }
  function fresh() {
    hangUp();
    tries = spoiled = 0;
    dial('calling');
  }

  function take(message) {
    let frame;
    try { frame = readFrame(message); } catch { return junk(); }
    spoiled = 0;
    onFrame(frame);
  }
  function junk() {
    if (++spoiled < SPOILED) return;
    hangUp();
    ended(ODD);
  }
  /** What to say, and when to try again. The numbers are the statuses of gRPC. */
  function ended(how, held = 0) {
    line = null;
    if (held >= ms.held) tries = 0;
    if (how === 16) { refused = performance.now(); return say('wrong'); } // the same one again would only shut the game's door for everybody
    if (how === 12 || how === ODD) { spoiled = 0; later(ms.odd); return say('odd'); }
    later(Math.min(ms.first * 2 ** tries++, near() ? ms.near : ms.most) * (1 - JITTER + 2 * JITTER * random()));
    if (how === 14) return say('unset');
    if (how !== 8 || state === 'open') say('away'); // 8: somebody has tried too many wrong ones. That says nothing about ours
  }

  return {
    start() { if (state === 'off') fresh(); },
    /** Again from the beginning and at once, also when a line is open: the passphrase or the port may be new. */
    retry() { if (state !== 'off') fresh(); },
    /** The game has just come up: the next try comes now. What is said stays until there is an answer. */
    hurry() { if (state === 'away' && !line) { clearTimeout(next); tries = 0; dial(); } },
    stop() { hangUp(); say('off'); },
    state: () => state,
  };
}

module.exports = { createLink };
