'use strict';
const { app, BrowserWindow, screen, ipcMain } = require('electron');
const { load, lock } = require('./bridge');

const WIDE = 420; // on a usual screen
const USUAL = { width: 2560, height: 1392 }; // without the taskbar
const CLEAR = 24; // space to the edges of the screen
const APART = 12; // and between two cards
const SIGNS = 0.18; // of the height: down there on the left the game shows food, water, health and injuries in a row
const BYE_MS = 8000; // how long the line after the last step stays, once it is in view
const LEAVE_MS = 300; // between our own window and the game neither of them is in front for a moment
const BACK_MS = 400; // a window that was closed by another program is back after this
const AGAIN_MS = 10000; // and only once in this time
const SETTLES_MS = 500; // while a window takes the keyboard Windows may take it away again for a moment
const TRIES = 9; // a page that does not come is given up after so many in a row, about a minute

/**
 * Where it stands: in a corner of the screen, clear of its edges and of the game's signs. `area` is the screen without the taskbar, `whole` all of it, as the game has it.
 * Another card can use the same corner: with the box of the `step` that is there it stands above it, or at the top below it.
 */
function placeStrip(corner, size, area, whole = area, step = null) {
  const x = /left$/.test(corner) ? area.x + CLEAR : area.x + area.width - CLEAR - size.width;
  const end = Math.min(area.y + area.height - CLEAR, corner === 'bottom-left' ? whole.y + whole.height * (1 - SIGNS) : Infinity);
  const y = /^bottom/.test(corner) ? end - size.height : area.y + CLEAR;
  const at = { x: Math.round(Math.max(area.x, x)), y: Math.round(Math.max(area.y, y)) };
  if (!step || !overlap({ ...at, ...size }, step)) return at;
  return { x: at.x, y: Math.max(area.y, /^bottom/.test(corner) ? step.y - APART - size.height : step.y + step.height + APART) };
}
const between = (n) => Math.round(Math.max(0, Math.min(n, 1)) * 10000) / 10000;
/** Where a box stands on the screen `whole`, as two numbers from 0 to 1: 0 at the left or the top edge, 1 at the right or the lower one. So a card that grows stays on the screen, and it is right on another screen too. */
const shareOf = (box, whole) => ({ x: between((box.x - whole.x) / Math.max(1, whole.width - box.width)), y: between((box.y - whole.y) / Math.max(1, whole.height - box.height)) });
/** And the way back: where a card of this size stands then. */
const placeAt = (at, size, whole) => ({ x: Math.round(whole.x + at.x * Math.max(0, whole.width - size.width)), y: Math.round(whole.y + at.y * Math.max(0, whole.height - size.height)) });
/** As large as it may get: a third of the height, so the game stays in view. For a long step on a small screen it is half of it, and then `wide`. `scale` makes the letters larger where the screen is large and Windows makes nothing bigger. */
function roomFor(area) {
  const scale = Math.max(1, Math.min(area.width / USUAL.width, area.height / USUAL.height));
  const width = Math.min(Math.round(WIDE * scale), area.width - 2 * CLEAR);
  return { scale, width, wide: Math.max(width, Math.min(Math.round(1.3 * WIDE * scale), Math.floor(area.width / 2))), height: Math.floor(area.height / 3), most: Math.floor(area.height / 2) };
}
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * The guide's current step, over the game and only there. Like the hover panel it never takes the mouse or the keyboard, except while the player moves it. `veiled` says whether pictures of the screen leave it out, and `onOpen` hears of each new window.
 * `onPlaced` hears that the player has let go of it, and where, or null if it stayed where it was.
 * `quiet` runs everything, shows nothing and makes no sound. A check that has to show it for a moment sets `volume` to 0.
 * `onView` hears each time it comes into view or is drawn anew, so that another card in this corner can make room.
 */
function createStrip({ preload, quiet = false, volume = quiet ? 0 : 1, onView = () => {}, veiled = () => true, onOpen = () => {}, onPlaced = () => {} }) {
  let win = null;
  let ready = null;
  let now = null; // what is in it, or null while it shows nothing
  let turn = 0; // counts the drawings. Whatever waits looks here whether it is still wanted
  let drawn = 0; // the last drawing that got its size and its corner, 0 while there is none
  let measured = null; // tells the drawing under way how large the page came out
  let last; // the step that was drawn last. A new one moves in
  let aloud = false; // read what is in it
  let said; // the step that was read aloud, so it isn't read twice
  let cut = false; // the player left after that, maybe in the middle of it
  let bye = null;
  let ours = null; // our own window, while the player works in it
  let playing = null; // is the game in front? Null while nobody knows
  let inView = false; // a quiet one only would be
  let going = null; // the moment before it goes because of another program
  let lost = 0; // when somebody else closed the window
  let once = null; // while somebody looks at it from Settings it lies over everything, also over our own window
  let moving = null; // while the player moves it: the window that has the mouse, since when, and where they have put it
  let torn = 0; // how often in a row the page did not come
  let leaving = false;
  const tell = (name, data) => win?.webContents.send('news', name, data);

  ipcMain.on('panel-size', (event, { turn: t, width, height }) => {
    if (event.sender === win?.webContents && t === turn) measured?.({ width: Math.ceil(width), height: Math.ceil(height) });
  });

  function open() {
    if (ready) return ready;
    win = new BrowserWindow({
      width: WIDE, height: 200, show: false, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true,
      hasShadow: false, roundedCorners: false, transparent: true, backgroundColor: '#00000000', title: 'Hauler\'s Handbook step',
      thickFrame: false, // Windows would keep a frame that nobody sees, and it takes a pixel of the page on a screen scaled to 200%
      // The key is pressed in the game, so nobody ever clicks in here: without this policy the browser would refuse to speak.
      webPreferences: { preload, sandbox: true, contextIsolation: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
    });
    win.setIgnoreMouseEvents(true);
    win.setContentProtection(veiled());
    lock(win.webContents);
    win.on('closed', gone);
    win.on('moved', () => { // maybe onto another screen, from the one with our window to the one with the game
      if (!moving) return;
      const { id, bounds } = screen.getDisplayMatching(win.getBounds());
      Object.assign(moving, { display: id, at: shareOf(win.getBounds(), bounds) });
    });
    win.on('blur', () => { if (moving?.win && Date.now() - moving.since > SETTLES_MS) settle(); }); // they have clicked into the game or into another window
    win.webContents.on('before-input-event', (_, { type, key }) => { if (moving && type === 'keyDown' && ['Enter', 'Escape'].includes(key)) settle(); });
    onOpen(win);
    win.webContents.on('render-process-gone', () => win?.destroy());
    ready = load(win, 'strip.html');
    return ready;
  }
  /** Drops the drawing that is there or under way. */
  function drop() { turn++; drawn = 0; measured?.(null); }
  /** The window can break or be closed by another program. The step comes back by itself then, but not in circles. If one of its files is held shut, it is asked for until whoever holds it lets go. */
  function gone() {
    win = ready = null;
    inView = false;
    drop();
    const wait = Date.now() - lost >= AGAIN_MS ? BACK_MS : torn ? AGAIN_MS : null;
    if (!now || wait === null || torn >= TRIES) return;
    lost = Date.now();
    setTimeout(() => { if (now && !win && !leaving) redraw(); }, wait);
  }
  app.on('before-quit', () => { leaving = true; });

  /** Puts it above everything, also above a game that has put itself on top since. Only the hover panel goes higher, because it answers the mouse. */
  function raise() {
    const others = BrowserWindow.getAllWindows().filter((w) => w !== win && !w.isFocusable());
    for (const w of [win, ...others]) w.setAlwaysOnTop(true, 'screen-saver');
  }

  const where = () => screen.getAllDisplays().find((d) => d.id === (moving?.display ?? now?.display)) ?? screen.getPrimaryDisplay();
  /** The card takes the mouse and the keyboard. The game would hide the mouse otherwise, and hear every click. */
  function grab() {
    if (moving.win === win) return;
    Object.assign(moving, { win, since: Date.now() });
    win.setFocusable(true);
    win.setSkipTaskbar(true);
    win.setMovable(true);
    win.setIgnoreMouseEvents(false);
    if (!quiet) { win.show(); win.focus(); }
  }
  /** It gives both back. A hidden window can't keep the keyboard, so that goes to what lies below: the game. */
  function release() {
    const taken = moving?.win;
    moving = null;
    if (!taken || taken !== win) return;
    exit();
    win.setMovable(false);
    win.setIgnoreMouseEvents(true);
    win.setFocusable(false);
  }
  function settle() {
    if (!moving) return;
    const { at = null } = moving;
    release();
    onPlaced(at);
  }

  const atOurs = () => !!ours && !ours.isDestroyed();
  const away = () => playing === false && !atOurs();
  /** The step belongs to the game. Over another program it goes, and our own window shows it itself, so there it only keeps out of the way. */
  function appear() {
    if (!now || !win) return;
    if (once || moving) enter();
    else if (away()) going ??= setTimeout(leave, LEAVE_MS);
    else if (atOurs() && overlap(ours.getBounds(), win.getBounds())) exit();
    else enter();
    if (drawn) read();
  }
  function enter() {
    clearTimeout(going);
    going = null;
    if (!drawn) return; // it comes as soon as it is drawn
    inView = true;
    if (!quiet && !win.isVisible()) win.showInactive();
    onView();
    if (!now.step) bye ??= setTimeout(hide, BYE_MS);
  }
  function exit() {
    clearTimeout(going);
    clearTimeout(bye);
    going = bye = null;
    inView = false;
    win?.hide();
  }
  /** The voice does not follow the player to another program. */
  function leave() {
    exit();
    if (said === undefined) return;
    cut = true;
    tell('quiet');
  }
  function inFront(w) {
    for (const event of ['move', 'resize', 'maximize', 'unmaximize']) { ours?.off(event, appear); w?.on(event, appear); }
    ours = w;
    appear();
  }
  app.on('browser-window-focus', (_, w) => { if (w !== win) inFront(w); });
  app.on('browser-window-blur', (_, w) => { if (!w || w !== win) inFront(null); });

  /** Draws what is in it now, learns how large that is, and puts the window in its corner. */
  async function draw() {
    drop();
    const mine = turn;
    await open().catch((err) => { if (mine !== turn) return; if (leaving) return drop(); torn++; win?.destroy(); throw err; }); // the next try opens a new one, but while the helper ends nothing is wrong
    if (mine !== turn) return;
    torn = 0;
    const { workArea, bounds } = where();
    const size = await new Promise((resolve) => { measured = resolve; tell('strip', { ...now, turn, fresh: last !== now.id, room: roomFor(workArea) }); });
    if (mine !== turn) return;
    const at = moving?.at ?? now.at;
    const place = { ...(at ? placeAt(at, size, bounds) : placeStrip(now.corner, size, workArea, bounds)), ...size };
    win.setBounds(place);
    const { width, height } = win.getBounds();
    if (width !== size.width || height !== size.height) win.setBounds(place); // on the way to a screen with another scale Windows stretches it
    raise();
    drawn = turn;
    last = now.id;
    appear();
    if (moving) grab();
  }
  const redraw = () => draw().catch((err) => console.error('strip:', err));
  for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(event, () => { if (now) redraw(); });

  /** Reads what is in it if that is wanted, but not twice, and not before it is in view: nobody wants it read into their other work. */
  function read() {
    const before = said === now.id;
    if (aloud && inView && (!before || cut)) { // whether it was cut off, only the page knows
      said = now.id;
      cut = false;
      tell('read', { volume, again: before });
    } else if (said !== undefined && !(aloud && before)) {
      said = undefined;
      tell('quiet');
    }
  }

  function hide() {
    release();
    clearTimeout(once);
    once = null;
    drop();
    now = null;
    last = said = undefined;
    exit();
    tell('quiet');
  }

  return {
    /**
     * Shows a step, or with null the line for whoever has just finished the last one. Asking again for what is there changes nothing.
     * `doneKey` and `hideKey` are left out when they don't work, `display` is the id of a screen (the main one if missing).
     * `at` is where the player has put it, and then the corner doesn't count. `backKey` goes a step back and is left out where there is none. `swapKey` changes over to a better loop and is there only when the step names one. `moveKey` is named until they have moved it, and `moves` while they do.
     * `job` names the job that the game tracks, and `then` says what comes after this. An answer of Help is `lent` and has no number, and `back` when a step waits under it. `ticks` says when the game sees that a step is done.
     */
    async show(step, { corner = 'top-right', display = null, doneKey = '', hideKey = '', moveKey = '', backKey = '', swapKey = '', at = null, moves = false, speak = false } = {}) {
      if (!step && !now) return; // everything was done before it came up
      const before = JSON.stringify(now);
      now = { id: step?.id ?? null, step: step && { n: step.n ?? null, of: step.of ?? null, title: step.title, how: step.how ?? [], keys: step.keys ?? [], way: step.way ?? null, elsewhere: !!step.ways && !step.way, ticks: step.ticks ?? null, job: step.job ?? null, about: step.about ?? null, point: step.point ?? null, trail: step.trail ?? null, why: step.idea ? step.why ?? null : null, idea: !!step.idea, then: step.then ?? null, lent: !!step.lent, back: !!step.back }, corner, display, doneKey, hideKey, moveKey, backKey, swapKey, at, moves };
      aloud = speak;
      if (win && JSON.stringify(now) === before) return appear(); // a drawing under way comes to that by itself
      clearTimeout(bye);
      bye = null;
      torn = 0;
      await draw();
    },
    /** "Show it once" in Settings: for `ms` it is in view whatever lies in front. Then `after` says what belongs there. */
    async once(ms, step, how, after) {
      if (!step) return;
      clearTimeout(once);
      once = setTimeout(() => { once = null; exit(); after(); }, ms);
      await this.show(step, how);
    },
    /** The player wants to move it: it comes up with this step wherever they are, takes the mouse, and keeps it until settle(), Enter, or a click somewhere else. */
    async move(step, how) {
      clearTimeout(once);
      once = null;
      moving ??= {};
      await this.show(step, { ...how, moves: true });
      if (moving && drawn) grab(); // the same step as before is not drawn again
    },
    settle,
    moves: () => !!moving,
    /** `veiled` says something else now. */
    veil() { win?.setContentProtection(veiled()); },
    /** What is in front, as the reader sees it: the game, another program, or null while nobody looks. A game may put itself on top when it comes to the front. */
    game(front) { playing = front && front.game; appear(); if (playing && inView) raise(); },
    /** Is the step out of the player's sight? It doesn't follow into another program, and our own window can lie over it, with any of its pages. A key has to answer in another way there. */
    away: () => away() || (atOurs() && !inView),
    hide,
    /** Where the step stands, or null while it is out of sight. */
    box: () => (inView && win ? win.getBounds() : null),
    window: () => win,
  };
}

module.exports = { createStrip, placeStrip, placeAt, shareOf, roomFor };
