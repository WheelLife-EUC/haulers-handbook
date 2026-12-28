'use strict';
const path = require('node:path');
const { spawn } = require('node:child_process');
const readline = require('node:readline');

const GIVE_UP_AFTER = 5; // quick failures in a row
const STEADY_MS = 30000; // running this long means the last failure is history
const NOT_RUNNING = "The screen reader isn't running. You can start it again in Settings.";
const TOO_LONG = 'Reading took too long. Try again.';
const PROBLEMS = {
  closed: "The game isn't open.",
  minimized: 'The game is minimized. Go back to it and press the key again.',
  black: "The game's picture came out black. Set it to borderless window in its graphics settings.",
  failed: 'The screen could not be read. Try again.',
};

const add = (a, b) => {
  const right = Math.max(a.x + a.w, b.x + b.w);
  const bottom = Math.max(a.y + a.h, b.y + b.h);
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { text: `${a.text} ${b.text}`, x, y, w: right - x, h: bottom - y };
};
/** The size of the print of two pieces. Beside something much taller a word counts by its own height, for that is a part of a picture which was read as letters. */
const sizeOf = (a, b) => (Math.max(a, b) > Math.min(a, b) * 2.5 ? Math.min(a, b) : Math.max(a, b));
/** Is b the next piece of the same line as a? */
function follows(a, b) {
  const tall = sizeOf(a.h, b.h);
  const space = b.x - (a.x + a.w);
  return Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)) < tall * 0.5 && space > -tall * 0.5 && space < tall * 1.6;
}

/** The text reader's words as lines of text. A wide gap means another column, so it starts a new line. Text at the side of the `area` that was read may go on outside of it: `cut`. Above the first line there may be more: `edge`. */
function toLines(words, area = null) {
  const pieces = [];
  for (const list of words) {
    let line = null;
    for (const [text, x, y, w, h] of list) {
      const word = { text, x, y, w, h };
      if (line && x - (line.x + line.w) < Math.max(line.h, h) * 1.6) line = pieces[pieces.length - 1] = add(line, word);
      else pieces.push((line = word));
    }
  }
  // The reader sometimes cuts a line in two, often at a hyphen, and gives the parts in any order.
  pieces.sort((a, b) => a.x - b.x);
  const out = [];
  for (const p of pieces) {
    const i = out.findIndex((l) => follows(l, p));
    if (i >= 0) out[i] = add(out[i], p); else out.push(p);
  }
  const isCut = (l) => area && (l.x - area[0] < l.h / 2 || area[0] + area[2] - (l.x + l.w) < l.h / 2);
  const isEdge = (l) => area && l.y - area[1] < l.h * 2;
  return out.map((l) => ({ ...l, ...(isCut(l) && { cut: true }), ...(isEdge(l) && { edge: true }) })).sort((a, b) => a.y - b.y || a.x - b.x);
}

function spawnPowerShell({ auto }) {
  const script = path.join(__dirname, 'reader.ps1').replace('app.asar', 'app.asar.unpacked'); // PowerShell can't look into the one file that an installed helper is packed in
  return spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, ...(auto ? [] : ['-AutoOff'])], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
}

/** Keeps the text reader running and passes on what it sees. */
function createHover({ onRead, onMoved = () => {}, onStatus = () => {}, onFront = () => {}, onKey = () => {}, spawnReader = spawnPowerShell, auto = true, retryMs = 1500, pageMs = 10000 }) {
  let child = null;
  let wanted = false;
  let failures = 0;
  let timer = null;
  let trouble = '';
  let state = { state: 'off', message: '' };
  let keyed = false; // the key asked for the last reading. What that brought up is looked at again although the panel is off
  let front = null; // is the game in front, does it hide the mouse, and the middle of the screen it is on. Null while nobody looks
  const setFront = (next) => { if (JSON.stringify(next) !== JSON.stringify(front)) onFront(front = next); };
  const tell = (name, message = '') => { state = { state: name, message }; onStatus(state); };
  const send = (text) => { if (child?.stdin?.writable) child.stdin.write(`${text}\n`); };

  let keys = {}; // the helper's own, for the reader to look out for in the game: { name: { held, key } }
  const sendKeys = () => send(['keys', ...Object.entries(keys).map(([name, k]) => `${name}:${k.held}:${k.key}`)].join(' '));

  let own = []; // the helper's windows over the game, as Windows numbers them. The reader blackens them in its picture, so it never reads what the helper wrote
  const sendOwn = () => send(['own', ...own].join(' '));

  let page = null; // the page that is being read
  let overdue = 0; // answers still to come that nobody waits for any more
  function endPage(problem, seen) {
    const p = page;
    page = null;
    clearTimeout(p?.timer);
    if (problem) p?.reject(new Error(problem)); else p?.resolve(seen);
  }
  function takePage(m) {
    if (overdue) { overdue--; return; }
    if (m.problem || !Array.isArray(m.words)) endPage(PROBLEMS[m.problem] ?? PROBLEMS.failed);
    else endPage('', { ms: m.ms, screen: m.screen, words: m.words, lines: toLines(m.words), bars: m.bars ?? [], again: m.again ?? [] });
  }

  let crop = null; // the part of the kept picture that was asked for
  let late = 0; // answers still to come that nobody waits for any more: the next one who asks must not get them
  function endCrop(jpg = '') { const c = crop; crop = null; clearTimeout(c?.timer); c?.resolve(/^[A-Za-z0-9+/]+=*$/.test(jpg) ? jpg : null); }

  function handle(line) {
    let m;
    try { m = JSON.parse(line); } catch { return; } // PowerShell can print warnings of its own
    if (m.type === 'ready') tell('watching');
    else if (m.type === 'key') { if (Object.hasOwn(keys, m.name)) onKey(m.name); }
    else if (m.type === 'moved') { keyed = false; onMoved(m.near === true); }
    else if (m.type === 'front') setFront({ game: m.game === true, aims: m.aims === true, at: Number.isFinite(m.x) && Number.isFinite(m.y) ? { x: m.x, y: m.y } : null });
    else if (m.type === 'read' && Array.isArray(m.words) && (auto || ['key', 'whole'].includes(m.why) || (keyed && m.why === 'again'))) {
      if (m.why === 'key') keyed = true; // word that the mouse has left the last place can come after the key was pressed
      const flags = Object.fromEntries(['aims', 'box', 'black'].filter((k) => m[k] === true).map((k) => [k, true]));
      onRead({ why: m.why, ms: m.ms, ...flags, cursor: m.cursor, lines: toLines(m.words, m.area) });
    }
    else if (m.type === 'page') takePage(m);
    else if (m.type === 'crop') { if (late) late--; else endCrop(String(m.jpg ?? '')); }
    else if (m.type === 'error' || m.type === 'problem') { trouble = String(m.message ?? ''); if (m.type === 'problem') tell('watching', trouble); }
  }

  function launch() {
    const started = Date.now();
    const p = spawnReader({ auto });
    child = p;
    p.stdin?.on?.('error', () => {}); // it may close while we write; 'exit' deals with that
    if (Object.keys(keys).length) sendKeys();
    if (own.length) sendOwn();
    p.stderr?.on?.('data', (d) => { trouble = String(d).trim().split('\n')[0] || trouble; });
    readline.createInterface({ input: p.stdout }).on('line', handle);
    let ended = false;
    const end = () => {
      if (ended || child !== p) return;
      ended = true;
      child = null;
      overdue = late = 0;
      endPage(PROBLEMS.failed);
      endCrop();
      if (!wanted) return;
      onMoved(); // nobody is watching what it read last any more
      setFront(null);
      failures = Date.now() - started > STEADY_MS ? 1 : failures + 1;
      if (failures >= GIVE_UP_AFTER) { wanted = false; tell('stopped', trouble || 'The screen reader keeps closing.'); return; }
      tell('restarting', trouble);
      timer = setTimeout(launch, retryMs * 2 ** (failures - 1));
    };
    p.on('exit', end);
    p.on('error', (err) => { trouble = err.message; end(); });
  }

  return {
    start() { if (wanted) return; wanted = true; failures = 0; trouble = ''; tell('starting'); launch(); },
    stop() { wanted = false; clearTimeout(timer); send('quit'); child?.stdin?.end?.(); child = null; overdue = late = 0; endPage(NOT_RUNNING); endCrop(); onMoved(); setFront(null); tell('off'); },
    setKeys(next) { keys = next; sendKeys(); },
    setOwn(next) { own = next; sendOwn(); },
    setAuto(on) { auto = !!on; keyed = false; send(on ? 'auto on' : 'auto off'); },
    /** Read now, at the mouse or at a given spot in real screen pixels. Says false if no reader is there to do it. */
    scanNow(at = null) { keyed = true; send(at ? `scan ${Math.round(at.x)} ${Math.round(at.y)}` : 'scan'); return !!child; },
    /** Read the whole window of the game, for whoever pressed the key where no name is. */
    whole() { send('whole'); },
    /** Look where the mouse is after that while, although it moves. The answer comes as "follow". */
    follow(ms, box = false) { send(`follow ${ms}${box ? ' box' : ''}`); },
    /** Read the same spot once more after a while, unless the mouse has moved on by then. With `box` the place where the inventory opens the box of an item. */
    again(ms, box = false) { send(`again ${ms}${box ? ' box' : ''}`); },
    /**
     * Reads the whole screen the game is on, once. Who asks while that runs gets the same answer.
     * `quiet`: nobody pressed for it, so only the game's own window is read, and only while it is in front.
     * `small`: in another size, for a second look. `keep`: the reader holds on to the picture until the next page, so that crop() can ask for a part of it.
     * `bars` are the level bars found on it: [x, y, length, bright part, marker or -1]. `again` is what the other readings of the corner with the money gave.
     */
    readPage({ quiet = false, keep = false, small = false } = {}) {
      if (page) return page.promise;
      if (!child) return Promise.reject(new Error(wanted ? PROBLEMS.failed : NOT_RUNNING));
      page = Promise.withResolvers();
      page.timer = setTimeout(() => { overdue++; endPage(TOO_LONG); }, pageMs);
      send(quiet ? `page game${keep ? ' keep' : ''}${small ? ' small' : ''}` : 'page');
      return page.promise;
    },
    /** That part of the page that was read last with `keep`, as a JPG in base64. Null when there is none, or while somebody else waits for theirs. The reader writes no file, and has forgotten the picture then. */
    crop({ x, y, w, h }) {
      if (crop || !child) return Promise.resolve(null);
      const c = crop = Promise.withResolvers();
      c.timer = setTimeout(() => { if (crop === c) { late++; endCrop(); } }, pageMs);
      send(['crop', ...[x, y, w, h].map(Math.round)].join(' '));
      return c.promise;
    },
    status: () => state,
  };
}

module.exports = { createHover, toLines, PROBLEMS, NOT_RUNNING };
