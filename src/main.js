'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, shell, globalShortcut, screen, safeStorage } = require('electron');
const { createService } = require('./service');
const { createHover, NOT_RUNNING } = require('./hover/hover');
const { codeOf, createEars } = require('./hover/keys');
const { createPanel } = require('./hover/panel');
const { createWatch } = require('./hover/watch');
const { createRankReader } = require('./hover/ranks');
const { createFreightReader } = require('./hover/freightreader');
const { createKioskReader } = require('./hover/kiosk');
const { isShop } = require('./hover/shops');
const { createRefineryReader } = require('./hover/refinery');
const { createStrip } = require('./strip');
const { createJobCard } = require('./jobcard');
const { createNowCard } = require('./nowcard');
const { connect, lock, page, UI } = require('./bridge');
const { createBackdrop } = require('./backdrop');
const { pickBounds, settle, least, fits, lettersOn, sizes, grown, overlay, SIZES } = require('./window');
const { okLink, OWN } = require('./links');
const { createUpdates } = require('./update');
const { dueIn } = require('./data/due');

const QUIET = process.env.HELPER_QUIET === '1'; // tests: run everything, show nothing
// Installed, the folder of the program is replaced with every new version, so what the player has written down lies elsewhere.
const DATA = path.resolve(process.env.HELPER_DATA || (app.isPackaged ? path.join(app.getPath('appData'), app.getName(), 'data') : path.join(__dirname, '..', 'data')));
const REFRESH_MS = 30 * 60000;
const RETRY_MS = 60000; // the first time, then twice as long each time
const RING_MS = 3000;
const SAMPLE_MS = 7000;
const VEIL_MS = 120; // until Windows has taken a window out of the pictures of the screen
const after = (ms) => new Promise((r) => setTimeout(r, ms));
const SAMPLE_STEP = { id: 'sample', title: 'Your next step stands here', how: ['It comes up by itself with the job you track.', 'Put it where it hides nothing you need.'] };
const ONCE_MS = 12000; // "Show it once" in Settings
const COPIED = 1500; // letters: a name, an address or who gets what of twelve people, no more is ever put on the clipboard
const LAST_MS = 1000; // so long the window waits at most for what was typed a moment before it is shut
const HELP_MS = 10 * 60000; // so long the help after an accident stays on the card at most
const JUST_MS = 60000; // an accident from before the helper was open is no news
/** What the game shows, so that the step ticks itself off: how the card says it. */
const SEES = { seat: 'when you sit down in your ship', takeoff: 'when you take off', jump: 'after the jump', landed: 'when you have landed', place: 'when you arrive' };
const PRELOAD = path.join(__dirname, 'preload.js');
const complain = (what) => (err) => console.error(`${what}:`, err);
/** What the player reads over the game when the text reader is not there. Its own last words are for Settings. */
const NO_READER = { restarting: 'The screen reader stopped and is starting again. Press the key once more in a moment.', stopped: NOT_RUNNING };
/** Windows seals the passphrase of the game for the account of the player, and opens it for nobody else. */
const SEAL = {
  ready: () => safeStorage.isAsyncEncryptionAvailable(), seal: (text) => safeStorage.encryptStringAsync(text),
  open: async (sealed) => { const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(sealed); return { text: result, stale: shouldReEncrypt }; },
};

app.setPath('userData', path.join(DATA, 'electron'));
app.setAppUserModelId('HaulersHandbook');
if (!canSave()) failed(new Error(`It cannot save anything in ${DATA}.`), app.isPackaged ? 'Is the disk full, or does a virus scanner guard that folder?' : 'Move the whole folder of the helper somewhere else, for example into Documents, and start it there.'); // asked first, because the lock would only say no
else if (app.requestSingleInstanceLock()) app.whenReady().then(run).catch(failed); else app.exit(); // the helper that is already open comes to the front

function canSave() {
  const own = app.getPath('userData'); // the lock is made in here
  try {
    if (fs.statSync(own, { throwIfNoEntry: false })?.isFile()) fs.renameSync(own, `${own}-${Date.now()}`); // a file of that name is in the way
    for (const dir of [DATA, own]) {
      const probe = path.join(dir, `try-${process.pid}.tmp`);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(probe, '');
      fs.rmSync(probe, { force: true });
    }
    return true;
  } catch (err) { console.error(err); return false; }
}

/** Says what went wrong. Otherwise a bad start would leave a program running that nobody can see. */
function failed(err, advice = `Try this: delete the folder "cache" in ${DATA} and start the helper again. It gets everything in there again by itself. Your goals, notes and settings are kept.`) {
  console.error(err);
  if (!QUIET) dialog.showErrorBox('Hauler\'s Handbook could not start', `${err.message}\n\n${advice}`);
  app.exit(1);
}

function run() {
  const service = createService({ dir: DATA, lock: SEAL });
  const { api } = service;
  let win = null;
  let settings = api.settings();
  const tell = (name, data) => { if (win && !win.isDestroyed()) win.webContents.send('news', name, data); };

  // --- The panel over the game ---
  const inWords = (combo) => combo.replace('Control', 'Ctrl').replaceAll('+', ' + ');
  /** Streams and recordings show what stands over the game, unless the player wants it otherwise. Only while a page is read it is out of every picture: it would lie over the money down there. */
  const veiled = () => !settings.inStream || !!reading;
  const veil = () => { panel.veil(); strip.veil(); };
  /** The reader leaves these windows out itself, as long as pictures show them. */
  const tellReader = () => hover.setOwn([panel, strip].map((p) => p.window()).filter((w) => w && !w.isDestroyed()).map((w) => w.getNativeWindowHandle().readUInt32LE()));
  const panel = createPanel({
    preload: PRELOAD, quiet: QUIET, onGone: () => watch.gone(settings.hover), look: () => settings.look, wears: () => ({ letters: { small: 14 / 16, large: 19 / 16 }[settings.panelLetters], full: settings.panelMore }),
    veiled, onOpen: tellReader,
    hint: (again) => (settings.hover && keysOk.scan && service.nameKey(again) ? inWords(settings.keys.scan) : null), onNamed: () => service.namedKey(),
  });
  let playing = false; // is the game in front
  /** "It stands: In a corner" in Settings. Null: beside the thing. */
  const inCorner = () => (settings.panelCorner ? { corner: settings.panelCorner, display: playing ? gameScreen : null, step: strip.box } : null);
  let aims = false; // and does it hide the mouse
  const inGame = (ask) => (...how) => { if (!playing) return false; ask(...how); return true; };
  /** While there is no data every name is unknown, and that has nothing to do with what the player points at. */
  const lacking = () => (api.sources().some((s) => s.loading && s.savedAt == null) ? 'The helper is still getting its data. Try again in a moment.' : api.boot().hasData ? null : 'The helper has no data yet. Its window says why.');
  const watch = createWatch({
    service, panel: { show: (card, cursor, name) => panel.show(card, inView(cursor), name, inCorner()), hide: panel.hide, keep: (cursor, name) => panel.keep(inView(cursor), name) },
    again: inGame((ms, box) => hover.again(ms, box)), follow: inGame((ms, box) => hover.follow(ms, box)), whole: inGame(() => hover.whole()), lacking, onSeen: () => tell('hover', hoverStatus()),
  });
  const hover = createHover({
    auto: settings.hover, onRead: (r) => { watch.read(r).catch(complain('panel')); if (playing) { rankReader.saw(r.lines); freightReader.saw(r.lines); kioskReader.saw(r.lines); shopReader.saw(r.lines); refineryReader.saw(r.lines); } }, onMoved: (near) => { watch.moved(near)?.catch(complain('panel')); }, onFront: atFront, onKey: (name) => press(name, 'reader'),
    onStatus: ({ state, message }) => { tell('hover', hoverStatus()); if (message || NO_READER[state]) watch.failed(NO_READER[state] ?? message, eye()).catch(complain('panel')); },
  });
  const keysOk = {};
  function hoverStatus() { return { ...hover.status(), on: settings.hover, keys: { ...keysOk }, last: watch.last(), seen: watch.seen() }; }
  /** Nobody who plays looks for an answer on another screen. If the mouse is on one, or the game hides it, the middle of the game's screen counts. */
  function inView(point) {
    const game = playing && !point.aims && screen.getAllDisplays().find((d) => d.id === gameScreen);
    if (!game || (!aims && screen.getDisplayNearestPoint(screen.screenToDipPoint(point)).id === game.id)) return point;
    const { x, y, width, height } = game.bounds;
    return { ...screen.dipToScreenPoint({ x: x + width / 2, y: y + height / 2 }), aims: true };
  }
  const eye = () => inView(screen.dipToScreenPoint(screen.getCursorScreenPoint()));
  const overGame = (card, corner = null) => { watch.over(); return panel.show(card, eye(), null, corner).catch(complain('panel')); };
  const note = (text) => { overGame({ kind: 'note', name: text }); };
  /** Somebody picks a look in Settings, and a card in it comes up on the same screen. */
  function showLook() {
    const card = service.sample() ?? { kind: 'note', name: lacking() ?? 'This is what the panel looks like' };
    return overGame(card, { corner: settings.panelCorner || 'top-right', display: screen.getDisplayMatching(win.getBounds()).id, step: strip.box, stays: SAMPLE_MS });
  }
  /** "Show it once": the panel with the thing the page has drawn (`id`), or with `step` the step, as it comes up in the game, on the screen of this window and also over it. */
  function showPanel({ step = false, id = null } = {}) {
    const display = screen.getDisplayMatching(win.getBounds()).id;
    if (step) return strip.once(ONCE_MS, hand().step, { corner: settings.stripCorner, display, ...stepKeys(), speak: settings.speak }, showStep).catch(complain('strip'));
    const card = (id && service.card(id)) ?? service.sample() ?? { kind: 'note', name: lacking() ?? 'This is what the panel looks like' };
    return overGame(card, { corner: settings.panelCorner || 'top-right', display, step: strip.box, stays: ONCE_MS });
  }
  /** The ranks come by themselves while the page with them is open. The helper's own windows stay in streams meanwhile: they are only black in the reader's picture. */
  const rankReader = createRankReader({
    signs: service.pageSigns, read: () => hover.readPage({ quiet: true }).then(service.seePage), take: service.takePage, may: () => playing && settings.hover && settings.readRanks,
    show: (got) => { overGame({ kind: 'page', ...got }, { corner: settings.panelCorner || 'top-right', display: gameScreen, step: strip.box }); tell('page', got); },
  });
  /** What lies in the store of the place comes by itself too, while the Freight Manager is open. */
  const freightReader = createFreightReader({
    signs: service.storeSigns, read: () => hover.readPage({ quiet: true }).then(service.seeStore), take: service.takeStore, may: () => playing && settings.hover && settings.readStore && service.storeKnown(),
    show: (got) => { overGame({ kind: 'page', ...got }, { corner: settings.panelCorner || 'top-right', display: gameScreen, step: strip.box }); },
  });
  /** An order at a refinery gets its timer by itself, as soon as its page is looked at. */
  const refineryReader = createRefineryReader({
    signs: service.orderSigns, read: (small) => hover.readPage({ quiet: true, small }).then(service.seeRefinery), take: service.takeRefinery, may: () => playing && settings.hover && settings.readRefinery,
    show: (got) => { overGame({ kind: 'page', ...got }, { corner: settings.panelCorner || 'top-right', display: gameScreen, step: strip.box }); },
  });
  /** Notes what a kiosk or a shop says. A picture of its cards is kept only for somebody who shares prices. */
  const noting = (take) => async (facts, seen) => {
    const id = take(facts, seen);
    if (!id || !seen.area || !service.wantsPicture()) return;
    const jpg = await hover.crop(seen.area);
    if (jpg) service.kioskPicture(id, jpg);
  };
  /** The prices at a cargo kiosk, noted while it is open. Nothing comes up over the game for it. */
  const kioskReader = createKioskReader({
    read: (small) => hover.readPage({ quiet: true, small, keep: service.wantsPicture() }).then(service.seeKiosk), usual: service.kioskUsual, may: () => playing && settings.hover && settings.notePrices,
    take: noting(service.takeKiosk),
  });
  /** The same in a shop for gear. */
  const shopReader = createKioskReader({ signs: isShop, read: (small) => hover.readPage({ quiet: true, small, keep: service.wantsPicture() }).then(service.seeShop), usual: service.shopUsual, take: noting(service.takeShop), may: () => playing && settings.hover && settings.notePrices });
  /** Reads the page that is open in the game and writes down what it says about the player. */
  let reading = null; // the key can be pressed twice while one page is being read: both get the same answer
  function takeSeen(seen) {
    const found = service.seePage(seen);
    if (found.page === 'reputation') rankReader.began(found.ranks);
    return service.takePage(found);
  }
  function readPage() {
    if (reading) return reading;
    reading = after(settings.inStream ? VEIL_MS : 0).then(() => hover.readPage()).then(takeSeen).catch((err) => ({ ok: false, title: err.message, lines: [], unsure: [] })).finally(() => { reading = null; veil(); });
    veil();
    return reading;
  }

  /** Says over the game what is ready by now, and what the game itself has to say. A sound goes with it, because nobody watches a clock while they fly. Not beside the mouse: that is the middle of the view then. */
  function ring(...notes) {
    const timers = service.ring(notes);
    if (!timers.length) return;
    overGame({ kind: 'timer', timers }, { corner: settings.stripCorner, display: playing ? gameScreen : null, step: strip.box });
    if (!QUIET) shell.beep();
  }

  // --- The step of what the player follows, in a corner of the game's screen: of "Guide me", or of a way, a run, a way to earn or a job they pressed "Show it over the game" for ---
  const strip = createStrip({ preload: PRELOAD, quiet: QUIET, onView: panel.clear, veiled, onOpen: tellReader, onPlaced: placed });
  let gameScreen = null; // the one the game was on last
  let live = false; // does the game tell what goes on
  const jobCard = createJobCard({ tracked: () => api.tracked(), again: () => showStep() });
  const nowCard = createNowCard({ on: () => settings.nowCard, ideas: () => api.ideas(), fits: (idea) => api.ideaFits(idea), again: () => showStep() });
  /**
   * What belongs on the card: an answer of Help that was lent to it, else the job the game tracks, whether the card is switched on or not, else what is followed, with the step that is next, null when every step is done.
   * With none of these it is an idea what to do now, `idea` with its kind.
   * Until its questions were answered the guide is only on offer, as on the start page. A step without a name of its own gets one, else nobody could tell a new one from the old.
   */
  function hand() {
    const l = api.lent();
    if (l) return { on: true, lent: true, step: { ...l.step, id: `answer:${l.id}`, lent: true, back: l.back !== null && settings.strip, how: l.step.how.slice(0, helped?.id === l.id ? 2 : undefined) } };
    const j = jobCard.now();
    if (j) return { on: !j.hidden, job: true, step: j.step };
    const f = api.followed();
    const { on, asked, step } = api.coach();
    const own = f && f.kind !== 'path';
    const i = nowCard.now(!!own || (settings.strip && on && asked && !!step));
    const next = i ? { on: !i.hidden, idea: i.kind, step: { ...i.step, idea: i.kind !== 'guide' } } : own ? { on: true, step: api.stepCard() ?? { ...f.step, id: [f.kind, f.id, f.n].join(':') } } : { on: on && asked, step };
    const sees = live && SEES[next.step?.doneBy ?? next.step?.sign];
    return sees ? { ...next, step: { ...next.step, ticks: `Done by itself ${sees}` } } : next;
  }
  /** A key that another program has is not promised. */
  const stepKeys = () => ({ doneKey: keysOk.step ? settings.keys.step : '', hideKey: keysOk.strip ? settings.keys.strip : '', moveKey: keysOk.move ? settings.keys.move : '', backKey: keysOk.back && !hand().lent && !hand().job && !hand().idea && api.backTo() ? settings.keys.back : '', swapKey: keysOk.swap && hand().step?.swap ? settings.keys.swap : '', at: settings.stripAt });
  let lent = false; // was it an answer of Help, a tracked job or an idea that stood there last
  /** Shows the step there is now, or nothing. Asking again when nothing changed does nothing. An answer comes whether the card is switched on or not. */
  function showStep() {
    if (strip.moves()) return moveStrip();
    const now = hand();
    const [on, over] = [now.lent || (now.on && (now.job || now.idea || settings.strip)), lent && !now.step]; // whoever has done every step was told so before the answer came
    lent = !!(now.lent || now.job || now.idea);
    if (!on || over) return strip.hide();
    strip.show(now.step, { corner: settings.stripCorner, display: gameScreen, ...stepKeys(), speak: settings.speak }).catch(complain('strip'));
  }

  let movesOn = null; // the screen on which the player moves the card, and whether they came from this window
  /** The player takes the card and puts it where they want it. If nothing stands on it now, a sample does. */
  function moveStrip() {
    movesOn ??= { display: playing || !win ? gameScreen : screen.getDisplayMatching(win.getBounds()).id, here: !playing };
    strip.move(hand().step ?? SAMPLE_STEP, { corner: settings.stripCorner, display: movesOn.display, ...stepKeys() }).catch(complain('strip'));
  }
  /** They have let go of it. Null: it stands where it stood. */
  function placed(at) {
    const here = movesOn?.here;
    movesOn = null;
    if (at) api.setSettings({ stripAt: at });
    showStep();
    if (here) front();
  }

  let helped = null; // the help an accident has put on the card: { id, at, end }
  let fell = null; // when the accident was that is known already
  /** The card belongs to the step again. */
  function giveBack() {
    clearTimeout(helped?.end);
    helped = null;
    api.unfollow({ kind: 'answer' });
  }
  /** The player is down or has died: the first two steps of what helps then come onto the card. They go when the player is up again, with either key, or after a while. */
  function trouble({ state, now }) {
    jobCard.game(!!now);
    if (!!now !== live) { live = !!now; showStep(); }
    nowCard.game({ state, now });
    if (!now) return; // the line is often cut for a moment then
    const { happened: h } = now;
    if (helped && h?.at !== helped.at) { if (api.lent()?.id === helped.id) giveBack(); else { clearTimeout(helped.end); helped = null; } }
    if (!h || h.at === fell) return;
    fell = h.at;
    if (!settings.showHelp || !h.help || Date.now() - h.at > JUST_MS) return;
    helped = { id: h.help, at: h.at, end: setTimeout(() => { if (api.lent()?.id === h.help) giveBack(); }, HELP_MS) };
    api.follow({ kind: 'answer', id: h.help });
  }
  /** The step goes to the screen the game is on, and is there only while somebody plays. */
  function atFront(front) {
    playing = front?.game === true;
    aims = front?.aims === true;
    if (!playing) { rankReader.stop(); freightReader.stop(); kioskReader.stop(); shopReader.stop(); refineryReader.stop(); }
    service.game.front(playing);
    const at = front?.at ? screen.getDisplayNearestPoint(screen.screenToDipPoint(front.at)).id : gameScreen;
    if (at !== gameScreen) { gameScreen = at; showStep(); }
    strip.game(front);
  }
  /** Says why there is no step, if there is none. */
  function noStep({ on, step }) {
    if (on && step) return false;
    note(on ? 'You have done every step' : api.coach().on ? 'Answer the questions under Guide me in the window first' : 'Turn on Guide me in the window first');
    return true;
  }

  // --- Keys that work while the game has the keyboard ---
  const pressed = {}; // when each came last
  /** A key that is held down repeats itself: a switch would end up anywhere, and a second step would be ticked off. To read twice in a row is fine. */
  function held(name) {
    const before = pressed[name];
    pressed[name] = performance.now();
    return pressed[name] - before < ({ step: 1200, back: 1200, swap: 1200, scan: 300 }[name] ?? 600);
  }
  const actions = {
    window() { if (win?.isFocused()) return win.minimize(); front(); tell('find'); },
    hover() { api.setSettings({ hover: !settings.hover }); note(settings.hover ? 'Hover panel on. Rest the mouse on an item, or look straight at one.' : `Hover panel off.${keysOk.scan ? ` ${inWords(settings.keys.scan)} still shows it.` : ''}`); },
    scan() { service.usedKey(); watch.press(); return hover.scanNow() ? undefined : watch.failed(NO_READER[hover.status().state] ?? NOT_RUNNING, eye()); },
    async page() {
      note('Reading the page…');
      const got = await readPage();
      overGame({ kind: 'page', ...got });
      tell('page', got);
    },
    step() {
      const now = hand();
      if (now.lent) return giveBack();
      if (now.job) return note('The game ticks off the job you track by itself');
      if (now.idea && now.idea !== 'guide') { // nothing of it is ticked off: the key brings the next one
        if (!nowCard.next()) return note('There is no other idea right now');
        showStep();
        return strip.away() ? note(`Another idea: ${hand().step.title}`) : undefined;
      }
      if (!now.idea && noStep(now)) return;
      const more = api.stepDone();
      if (!settings.strip || strip.away() || !(more ?? api.coach().asked)) note(`Done: ${now.step.title}`); // with the last step of a way the card goes, and would leave the press without an answer
    },
    /** One step back, for whoever went on too early. */
    back() {
      const now = hand();
      if (now.lent) return giveBack();
      if (now.job) return note('The game says how far the job you track is, so there is no step back');
      if (now.idea && now.idea !== 'guide') return note('This is only an idea, so there is no step back');
      const to = api.stepBack();
      if (!to) return note(now.step ? 'This is the first step' : 'There is no step to go back to');
      note(`Back to: ${to.title}`);
    },
    /** From the loop they fly to the better one that the card names. */
    swap() {
      const got = api.swapLoop();
      note(got ? `Your loop is now ${got.name}` : 'There is no better loop to change over to right now');
    },
    strip() {
      const now = hand();
      if (now.lent) return giveBack();
      if (now.job) { jobCard.turn(); showStep(); return note(now.on ? 'The job you track is hidden. The next one comes up again.' : 'The job you track comes up in the game'); }
      if (now.idea) { nowCard.turn(); showStep(); return note(now.on ? 'The idea is hidden. The next one comes after a job that you track.' : 'What you can do now comes up in the game'); }
      const unseen = strip.away();
      api.setSettings({ strip: !settings.strip });
      if (!noStep(hand()) && unseen) note(settings.strip ? 'The step comes up in the game' : 'The step no longer comes up in the game');
    },
  };
  actions.move = () => (strip.moves() ? strip.settle() : moveStrip());
  let picking = false; // a box in Settings waits for keys. Windows would hand those of the helper to the helper, and the box would never hear of them
  function pickKeys(on) { picking = on === true; bindKeys(); tell('hover', hoverStatus()); }
  const isNew = createEars();
  async function press(name, way) {
    if (picking || !isNew(name, way)) return;
    if (held(name)) return name === 'scan' ? watch.holding() : undefined;
    try { await actions[name](); } catch (err) { console.error(err); note(err.message); } // such as a disk that is full
  }
  function bindKeys() {
    globalShortcut.unregisterAll();
    if (picking) return;
    for (const [name, combo] of Object.entries(settings.keys)) {
      try { keysOk[name] = !!combo && globalShortcut.register(combo, () => press(name, 'windows')); } catch { keysOk[name] = false; } // not a valid combination
    }
    hover.setKeys(Object.fromEntries(Object.entries(settings.keys).map(([name, combo]) => [name, keysOk[name] && codeOf(combo)]).filter(([, code]) => code))); // those of another program stay its own
  }

  service.on('settings', (next) => {
    const before = settings;
    settings = next;
    if (next.hover !== before.hover) { hover.setAuto(next.hover); if (!next.hover) watch.moved(); }
    if (next.onTop !== before.onTop) win?.setAlwaysOnTop(next.onTop, ABOVE);
    if (next.inStream !== before.inStream) veil();
    if (next.letters !== before.letters) scale();
    if (JSON.stringify(next.keys) !== JSON.stringify(before.keys)) bindKeys();
    showStep();
    tell('settings', next);
    tell('hover', hoverStatus());
  });
  for (const event of ['data', 'progress', 'book', 'game', 'ticked', 'followed', 'history']) service.on(event, (data) => tell(event, data));
  for (const event of ['book', 'followed']) service.on(event, showStep);
  service.on('game', trouble);
  service.on('note', (text) => ring(text));

  // --- New versions of the helper itself ---
  const updates = createUpdates({ updater: app.isPackaged ? require('electron-updater').autoUpdater : null, version: app.getVersion(), onChange: (now) => tell('update', now) });

  // --- The main window ---
  const ABOVE = 'pop-up-menu'; // by itself it would stay below the taskbar, and Windows takes that down while a game fills the screen
  const backdrop = createBackdrop({
    dir: DATA, sure: !service.lost, get: () => settings.background, set: (background) => { api.setSettings({ background }); }, read: (file) => nativeImage.createFromPath(file),
    choose: async () => (QUIET ? null : (await dialog.showOpenDialog(win, { title: 'A picture behind the pages', properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png'] }] })).filePaths[0] ?? null),
  });
  connect(ipcMain, {
    ...api, hoverStatus, readPage, pickKeys, showLook, showPanel, moveStrip: () => { actions.move(); }, letters, card: service.card, sizes: () => sizes(screen.getDisplayMatching(win.getBounds())), background: backdrop, restartHover: () => { hover.stop(); hover.start(); return hoverStatus(); },
    openLink: (url) => (okLink(url) ? shell.openExternal(url).then(() => true) : false),
    async openFolder() { const wrong = QUIET ? '' : await shell.openPath(DATA); if (wrong) throw new Error(wrong); },
    copy(text) { if (!QUIET) clipboard.writeText(String(text ?? '').slice(0, COPIED)); }, // the pages may not touch the clipboard themselves
    restart() { if (!QUIET) app.relaunch(); if (win) win.close(); else app.quit(); }, // the program ends with its window
    update: () => ({ ...updates.now(), home: app.isPackaged ? OWN : null }), updateCheck: () => updates.check(), updateNow: () => updates.install(),
    closing: () => { setImmediate(gone); },
  });
  const opens = pickBounds(settings.bounds, screen.getAllDisplays(), screen.getPrimaryDisplay().id);
  let size = lettersOn(settings.letters, screen.getDisplayMatching(opens)); // how large the letters of this window are, 1 for 100 %
  const want = grown(opens, size, screen.getDisplayMatching(opens));
  win = new BrowserWindow({
    ...want, minWidth: least(size).width, minHeight: least(size).height, show: false, backgroundColor: '#021e2a', title: 'Hauler\'s Handbook',
    titleBarStyle: 'hidden', titleBarOverlay: overlay(size, want.height), // the bar of the page moves the window. Windows still draws the three buttons into it, names them and shows its snap layouts at them
    icon: path.join(UI, 'icon.ico'), webPreferences: { preload: PRELOAD, zoomFactor: size, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  if (settings.onTop) win.setAlwaysOnTop(true, ABOVE);
  win.removeMenu();
  settle(win, want);
  lock(win.webContents);
  /** Puts the size of the letters on the window: on its page, on the least size it may get, and on the bar. */
  function scale() {
    if (!win) return;
    const display = screen.getDisplayMatching(win.getBounds());
    size = lettersOn(settings.letters, display);
    win.webContents.setZoomFactor(size);
    win.setMinimumSize(least(size).width, least(size).height);
    if (!win.isMaximized() && !win.isMinimized() && !win.isFullScreen()) { const now = win.getBounds(); const next = grown(now, size, display); if (next !== now) win.setBounds(next); }
    dress();
    tell('letters', size);
  }
  let dressed = null; // so high is the bar now that Windows draws its buttons into
  /** The bar of a low window is lower, and so are the buttons in it. */
  function dress() {
    const bar = overlay(size, win.getContentBounds().height);
    if (bar.height !== dressed) { dressed = bar.height; win.setTitleBarOverlay(bar); }
  }
  /** How large the letters are: 1, 1.25 or 1.5. With a number, in percent, they become so large from now on. */
  function letters(percent = null) {
    if (percent !== null) {
      if (!SIZES.includes(percent / 100)) throw new Error('Letters can be 100, 125 or 150 percent.');
      if (!fits(percent / 100, screen.getDisplayMatching(win.getBounds()))) throw new Error('Too large for this screen.');
      api.setSettings({ letters: percent / 100 });
    }
    return size;
  }
  win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(size)); // a page that is loaded anew begins at 100 % again
  win.on('resize', dress);
  win.on('moved', () => { if (lettersOn(settings.letters, screen.getDisplayMatching(win.getBounds())) !== size) scale(); }); // another screen may hold more, or need larger ones
  let ending = null;
  /** The page has handed over all that was typed, or it does not answer. */
  function gone() { if (!ending) return; clearTimeout(ending); ending = true; win?.close(); }
  win.on('close', (e) => { if (ending === true || loading) return; e.preventDefault(); if (ending) return; ending = setTimeout(gone, LAST_MS); tell('closing'); });
  let crashed = 0;
  win.on('blur', () => { if (picking) pickKeys(false); }); // a page that crashed or went away meanwhile doesn't say that it stopped waiting
  win.webContents.on('render-process-gone', () => { if (Date.now() - crashed > 10000) { crashed = Date.now(); win?.reload(); } }); // once, not in circles
  let loading = true; // the window comes by itself then. Shown any sooner, by a second start or a key, it would never be "ready-to-show"
  function front() {
    if (!win || loading || QUIET) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  let saving = null;
  const savePlace = () => { clearTimeout(saving); if (!win.isMinimized()) api.setSettings({ bounds: win.getNormalBounds(), maximized: win.isMaximized() }); };
  win.once('ready-to-show', () => {
    loading = false;
    process.on('uncaughtException', complain('unexpected')); // Electron would put a box with program text in front of the game
    if (settings.maximized && !QUIET) win.maximize();
    front();
    showStep(); // not before this window is in front, because it may cover the corner
    service.game.start().catch(complain('game'));
    setInterval(() => { try { ring(); } catch (err) { complain('timers')(err); } }, RING_MS);
    for (const event of ['resize', 'move', 'maximize', 'unmaximize']) win.on(event, () => { clearTimeout(saving); saving = setTimeout(savePlace, 500); });
    win.on('close', savePlace);
  });
  win.on('closed', () => { win = null; app.quit(); });
  app.on('second-instance', front);
  app.on('before-quit', () => { service.game.stop(); service.keep(); }); // writes down the last amount. Any later the step would open a new window for that
  app.on('will-quit', () => { globalShortcut.unregisterAll(); hover.stop(); });
  // The voice of Windows can hold the program in the background for up to 20 seconds, long after everything is closed and saved.
  // In a new folder one thing may not be saved yet: Electron writes down what opens the passphrase again only after 10 seconds, or when it ends by itself.
  app.on('quit', () => { updates.finish(); if (fs.existsSync(path.join(app.getPath('userData'), 'Local State'))) process.kill(process.pid); });
  win.loadURL(page('index.html'));

  bindKeys();
  hover.start();
  const refresh = () => api.refresh().catch(complain('refresh'));
  let retry = null;
  let pause = RETRY_MS;
  let next = null; // prices that turn too old between two looks come at once then
  /** Just after the PC wakes up nobody answers yet. That is no reason to show old prices for another half hour. */
  service.on('data', ({ offline, sources }) => {
    const due = dueIn(sources, Date.now(), REFRESH_MS);
    clearTimeout(next);
    if (due !== null) next = setTimeout(refresh, due);
    clearTimeout(retry);
    if (offline) retry = setTimeout(refresh, pause);
    pause = offline ? Math.min(pause * 2, REFRESH_MS) : RETRY_MS;
  });
  refresh();
  setInterval(refresh, REFRESH_MS);
  if (!QUIET) updates.start();
}
