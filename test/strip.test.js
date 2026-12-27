'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { pathToFileURL } = require('node:url');
const { placeStrip, roomFor, placeAt, shareOf } = require('../src/strip');

const main = { x: 0, y: 0, width: 2560, height: 1392 };
const left = { x: -2560, y: 356, width: 2560, height: 1393 };
const small = { x: 0, y: 0, width: 1093, height: 574 };
const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

test('it stands in the chosen corner of the screen, clear of both edges', () => {
  const size = { width: 420, height: 260 };
  for (const area of [main, left, small]) for (const corner of CORNERS) {
    const p = placeStrip(corner, size, area);
    const gap = { left: p.x - area.x, right: area.x + area.width - p.x - size.width, top: p.y - area.y, bottom: area.y + area.height - p.y - size.height };
    const [end, side] = corner.split('-');
    const at = `${corner} of ${area.width}x${area.height}`;
    assert.ok(Object.values(gap).every((g) => g >= 16), `${at}: ${JSON.stringify(gap)}`);
    assert.ok(gap[side] < 40 && (gap[end] < 40 || corner === 'bottom-left'), `${at}: ${JSON.stringify(gap)}`);
  }
});
test('at the bottom left it stands above the row of signs for food, water and health that the game has there', () => {
  const size = { width: 420, height: 260 };
  const under = (area, whole) => { const { y } = placeStrip('bottom-left', size, area, whole); return ((whole ?? area).y + (whole ?? area).height - y - size.height) / (whole ?? area).height; };
  for (const share of [under(main), under(left), under(small), under(main, { ...main, height: 1440 }), under({ ...main, y: 48 }, { ...main, height: 1440 })]) assert.ok(share > 0.17 && share < 0.19, share);
  assert.equal(placeStrip('bottom-left', size, { ...main, height: 1000 }, { ...main, height: 1440 }).y, 1000 - 24 - 260, 'nor behind a very high taskbar');
});
test('a card that comes by itself uses the same corner, clear of the step that is there', () => {
  const size = { width: 380, height: 150 };
  for (const area of [main, left]) for (const corner of CORNERS) {
    const free = placeStrip(corner, size, area);
    const step = { ...placeStrip(corner, { width: 420, height: 260 }, area), width: 420, height: 260 };
    assert.deepEqual(placeStrip(corner, size, area, area, null), free, 'without a step it stands in the corner itself');
    const p = placeStrip(corner, size, area, area, step);
    assert.equal(p.x, free.x);
    assert.equal(/^bottom/.test(corner) ? step.y - p.y - size.height : p.y - step.y - step.height, 12, corner);
  }
  assert.deepEqual(placeStrip('bottom-left', size, main, main, { x: -2000, y: 1000, width: 420, height: 260 }), placeStrip('bottom-left', size, main), 'the step is on the other screen');
});
test('a corner it does not know is the top right one', () => {
  const size = { width: 300, height: 100 };
  for (const corner of ['', 'middle', null, undefined]) assert.deepEqual(placeStrip(corner, size, main), placeStrip('top-right', size, main));
});
test('on a screen too small for it, its top left corner can still be read', () => {
  const tiny = { x: 100, y: 50, width: 300, height: 90 };
  for (const corner of CORNERS) {
    const p = placeStrip(corner, { width: 420, height: 300 }, tiny);
    assert.ok(p.x >= tiny.x && p.x < tiny.x + 40 && p.y >= tiny.y && p.y < tiny.y + 40, corner);
  }
});
test('it takes 420 pixels and a third of the height, more of both for a long step, and less on a narrow screen', () => {
  assert.deepEqual(roomFor(main), { scale: 1, width: 420, wide: 546, height: 464, most: 696 });
  assert.deepEqual(roomFor({ x: 0, y: 0, width: 1280, height: 672 }), { scale: 1, width: 420, wide: 546, height: 224, most: 336 });
  assert.equal(roomFor({ x: 0, y: 0, width: 1000, height: 672 }).wide, 500, 'never more than half of the screen');
  const { width, wide } = roomFor({ x: 0, y: 0, width: 360, height: 640 });
  assert.deepEqual([width, wide], [312, 312]);
});
test('on a large screen where Windows makes nothing bigger it grows with the screen, as the game does', () => {
  const { scale, width, height } = roomFor({ x: 0, y: 0, width: 3840, height: 2112 }); // 3840 x 2160 at 100%
  assert.deepEqual([Math.round(scale * 100), width, height], [150, 630, 704]);
  assert.equal(roomFor({ x: 0, y: 0, width: 5120, height: 1392 }).scale, 1, 'only wider');
  assert.equal(roomFor({ x: 0, y: 0, width: 1080, height: 1872 }).scale, 1, 'only taller');
});

// --- The window, with a stand-in for Electron: windows that are only numbers, and a page that answers after a moment ---
const STEP = { id: 'a', n: 4, of: 43, title: 'Call your ship', how: ['Pick your ship.', 'Take the lift.'] };
const NEXT = { ...STEP, id: 'b', n: 5, title: 'Take off' };
const moment = (ms = 50) => new Promise((r) => setTimeout(r, ms));
const asked = () => new Promise(setImmediate); // the page has been asked for its size and has not answered yet
const LARGE = { id: 1, scaleFactor: 1, workArea: main };
const FINE = { id: 2, scaleFactor: 1.5, workArea: left };

function paper(t, screens = [LARGE], options = {}) {
  const world = { broken: 0, half: 0, slow: 10 }; // how often the page does not load, or only a part of it, and how long it takes to answer
  const [app, screen, ipcMain] = [new EventEmitter(), new EventEmitter(), new EventEmitter()];
  const windows = []; // every window that was ever opened
  const at = (b) => screens.find(({ workArea: a }) => b.x >= a.x && b.x < a.x + a.width) ?? screens[0];
  class BrowserWindow extends EventEmitter {
    constructor(given) {
      super();
      Object.assign(this, { given, told: [], b: { x: 0, y: 0, width: given.width, height: given.height }, shown: false, gone: false, news: [], looks: [], raised: 0 });
      const answer = ({ turn, step }) => ipcMain.emit('panel-size', { sender: this.webContents }, { turn, width: 420, height: 200 + (step?.how.length ?? 0) * 20 });
      const send = (_, name, data) => { this.news.push([name, data]); if (name === 'strip') setTimeout(answer, world.slow, data); };
      this.webContents = Object.assign(new EventEmitter(), { send, executeJavaScript: async () => world.half-- <= 0, setWindowOpenHandler() {}, session: { setPermissionRequestHandler() {}, setPermissionCheckHandler() {} } });
      windows.push(this);
    }

    static getAllWindows() { return windows.filter((w) => !w.gone); }
    async loadURL() { await moment(4); if (this.gone || world.broken-- > 0) throw new Error('ERR_FAILED (-2)'); }
    /** On the way to a screen with another scale, Windows stretches a window once. */
    setBounds(b) { const by = at(b).scaleFactor / at(this.b).scaleFactor; this.b = { ...b, width: Math.round(b.width * by), height: Math.round(b.height * by) }; this.emit('resize'); }
    getBounds() { return { ...this.b }; }
    destroy() { if (this.gone) return; Object.assign(this, { gone: true, shown: false }); this.emit('closed'); }
    isDestroyed() { return this.gone; }
    isVisible() { return this.shown; }
    isFocusable() { return false; }
    showInactive() { if (!this.shown) this.looks.push('comes'); this.shown = true; }
    hide() { if (this.shown) this.looks.push('goes'); this.shown = false; }
    setIgnoreMouseEvents(...how) { this.told.push(['mouse', ...how]); }
    setContentProtection(...how) { this.told.push(['picture', ...how]); }
    setAlwaysOnTop() { this.raised++; }
    setFocusable(on) { this.takes = on; }
    setMovable(on) { this.loose = on; }
    setSkipTaskbar() {}
    show() { this.showInactive(); }
    focus() { this.focused = (this.focused ?? 0) + 1; }
    /** What it was told to draw and to read, in short. */
    log() { return this.news.map(([name, data]) => (name === 'strip' ? data.step?.title ?? 'bye' : name)).filter((x) => x !== 'quiet'); }
  }
  Object.assign(screen, { getAllDisplays: () => screens, getPrimaryDisplay: () => screens[0], getDisplayMatching: at });
  const [electron, file] = [require.resolve('electron'), require.resolve('../src/strip')];
  const before = [require.cache[electron], require.cache[file]];
  require.cache[electron] = { id: electron, filename: electron, loaded: true, exports: { app, screen, ipcMain, BrowserWindow } };
  delete require.cache[file];
  const strip = require('../src/strip').createStrip({ preload: 'preload.js', ...options });
  [require.cache[electron], require.cache[file]] = before;
  t.after(() => strip.hide());
  return { strip, app, screen, screens, windows, world, BrowserWindow };
}
/** Does it come to an end? Something that waits forever is never thrown away. */
const ends = (promise) => Promise.race([promise.then(() => true, () => true), moment(300).then(() => false)]);
/** Is it there again, sooner or later? */
async function returns(strip) { for (let i = 0; i < 200 && !strip.window()?.isVisible(); i++) await moment(10); return !!strip.window()?.isVisible(); }
const LONG = 600; // by then it would have come back

test('around the card the game shows through, and the window takes no mouse, no keyboard and no part in the pictures of the reader', async (t) => {
  const { strip } = paper(t);
  await strip.show(STEP);
  const { given, told } = strip.window();
  const { transparent, backgroundColor, frame, thickFrame, hasShadow, roundedCorners, focusable, show } = given;
  assert.deepEqual({ transparent, backgroundColor, frame, thickFrame, hasShadow, roundedCorners, focusable, show }, { transparent: true, backgroundColor: '#00000000', frame: false, thickFrame: false, hasShadow: false, roundedCorners: false, focusable: false, show: false });
  assert.deepEqual(told.toSorted(), [['mouse', true], ['picture', true]]);
});
test('a screen that changes while a step comes takes nothing away from the step', async (t) => {
  const { strip, screen } = paper(t);
  await strip.show(STEP);
  const coming = strip.show(NEXT, { speak: true });
  await asked();
  screen.emit('display-metrics-changed');
  assert.ok(await ends(coming));
  await moment();
  assert.deepEqual(strip.window().log(), ['Call your ship', 'Take off', 'Take off', 'read'], 'it is read once, after it was drawn');
  assert.ok(strip.window().isVisible());
});
test('of many steps in a row only the last one stays, and only that one is read', async (t) => {
  const { strip, windows } = paper(t);
  const all = Array.from({ length: 50 }, (_, i) => strip.show({ ...STEP, id: `s${i}`, title: `Step ${i}` }, { speak: true }));
  assert.ok(await ends(Promise.all(all)));
  await moment();
  assert.equal(windows.length, 1);
  assert.deepEqual(strip.window().log(), ['Step 49', 'read']);
});
test('hidden while a step comes, it stays hidden and says nothing', async (t) => {
  const { strip } = paper(t);
  await strip.show(STEP);
  const coming = strip.show(NEXT, { speak: true });
  await asked();
  strip.hide();
  assert.ok(await ends(coming));
  await moment();
  assert.equal(strip.window().isVisible(), false);
  assert.ok(!strip.window().log().includes('read'));
});
test('hidden and shown again at once, the step is there and is read', async (t) => {
  const { strip } = paper(t);
  strip.show(STEP, { speak: true });
  strip.hide();
  await strip.show(STEP, { speak: true });
  assert.ok(strip.window().isVisible());
  assert.deepEqual(strip.window().log(), ['Call your ship', 'read']);
});
test('closed by another program it comes back by itself, but not in circles', async (t) => {
  const { strip, windows } = paper(t);
  await strip.show(STEP, { speak: true });
  strip.window().destroy();
  assert.equal(strip.window(), null);
  assert.ok(await returns(strip));
  assert.deepEqual(strip.window().log(), ['Call your ship'], 'it was read before');
  strip.window().destroy();
  await moment(LONG);
  assert.equal(windows.length, 2);
  await strip.show(STEP);
  assert.ok(strip.window()?.isVisible(), 'asked for again, it is there again');
});
test('a step that comes while the window closes is shown all the same', async (t) => {
  for (const first of [false, true]) { // it closes while it loads, or later
    const { strip } = paper(t);
    if (!first) await strip.show(STEP);
    const coming = strip.show(NEXT);
    await asked();
    strip.window().destroy();
    assert.ok(await ends(coming));
    assert.ok(await returns(strip));
    assert.deepEqual(strip.window().log(), ['Take off']);
  }
});
test('closed after it was hidden, or because the helper ends, it stays away', async (t) => {
  const { strip, app, windows } = paper(t);
  await strip.show(STEP);
  strip.hide();
  strip.window().destroy();
  await moment(LONG);
  assert.equal(windows.length, 1);
  await strip.show(STEP);
  app.emit('before-quit');
  strip.window().destroy();
  await moment(LONG);
  assert.equal(windows.length, 2);
});
test('that its page did not come any more because the helper ends, is no fault', async (t) => {
  const { strip, app, windows, world } = paper(t);
  world.broken = 1; // so Electron says it while the window itself is still there
  const coming = strip.show(STEP);
  app.emit('before-quit');
  await coming;
  await moment(LONG);
  assert.deepEqual([windows.length, windows[0].log()], [1, []]);
});
test('it makes room when our own window grows or moves over it, and only while that one is in front', async (t) => {
  const { strip, app, BrowserWindow } = paper(t);
  await strip.show(STEP);
  const seen = () => strip.window().isVisible();
  const ours = new BrowserWindow({ width: 900, height: 600 });
  app.emit('browser-window-focus', {}, ours);
  assert.equal(seen(), true, 'it lies elsewhere');
  ours.setBounds(main);
  assert.equal(seen(), false, 'as large as the screen now');
  ours.setBounds({ x: 0, y: 700, width: 900, height: 600 });
  assert.equal(seen(), true);
  app.emit('browser-window-blur', {}, ours);
  ours.setBounds(main);
  assert.equal(seen(), true, 'the player is in the game');
});
test('a screen that is switched off sends it to the main one, and back when it is on again', async (t) => {
  const { strip, screen, screens } = paper(t, [LARGE, { ...FINE, scaleFactor: 1 }]);
  await strip.show(STEP, { display: 2 });
  assert.ok(strip.window().getBounds().x < 0);
  const [gone] = screens.splice(1);
  screen.emit('display-removed');
  await moment();
  assert.deepEqual(strip.window().getBounds(), { ...placeStrip('top-right', { width: 420, height: 240 }, main), width: 420, height: 240 });
  screens.push(gone);
  screen.emit('display-added');
  await moment();
  assert.ok(strip.window().getBounds().x < 0);
  assert.ok(strip.window().isVisible());
});
test('it keeps its size on the way to a screen with another scale', async (t) => {
  const { strip } = paper(t, [LARGE, FINE]);
  for (const display of [2, 1, 2]) {
    await strip.show(STEP, { display });
    const { width, height } = strip.window().getBounds();
    assert.deepEqual([width, height], [420, 240]);
  }
});

test('a page that did not load, or only a part of it, is asked for again', async (t) => {
  for (const what of ['broken', 'half']) {
    const { strip, world } = paper(t);
    world[what] = 1;
    await assert.rejects(strip.show(STEP), what);
    await strip.show(STEP);
    assert.ok(strip.window().isVisible(), what);
  }
});
test('whoever holds a file of the page shut lets go of it, and then the step is there without being asked for', async (t) => {
  const { strip, windows, world } = paper(t); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const pass = async (ms) => { for (let gone = 0; gone < ms; gone += 20) { t.mock.timers.tick(20); await asked(); } };
  world.half = 3; const first = strip.show(STEP).then(() => 'came', () => 'not yet'); await pass(100); assert.equal(await first, 'not yet');
  await pass(1000); assert.equal(windows.length, 2, 'asked for once more at once'); assert.equal(strip.window(), null);
  await pass(20000); assert.ok(strip.window()?.isVisible()); assert.equal(windows.length, 4);
  world.half = 1000; strip.window().destroy(); await pass(300000); assert.ok(windows.length < 14, `${windows.length} windows: a page that is gone for good is not asked for forever`);
  world.half = 0; await Promise.all([strip.show(NEXT), pass(100)]); assert.ok(strip.window().isVisible(), 'the next step asks again');
});
test('a page came as a whole when its script ran to the end and each stylesheet has something to say', async () => {
  const { load } = require('../src/bridge'); let asked = null;
  const win = { loadURL: async (url) => assert.match(url, /\/ui\/strip\.html$/), webContents: { executeJavaScript: async (code) => { asked = code; return true; } } }; await load(win, 'strip.html');
  const sheet = (n) => ({ sheet: { cssRules: { length: n } } }); const whole = (ran, ...links) => new Function('window', 'document', `return ${asked}`)({ ran }, { querySelectorAll: (css) => { assert.equal(css, 'link:not(#look)', 'the stylesheet of a look the page asks for again by itself'); return links; } });
  assert.equal(whole(true, sheet(3), sheet(1)), true); assert.equal(whole(undefined, sheet(3)), false); assert.equal(whole(true, sheet(3), sheet(0)), false); assert.equal(whole(true, { sheet: null }), false);
  win.webContents.executeJavaScript = async () => false; await assert.rejects(load(win, 'strip.html'), /strip\.html/);
  for (const name of ['panel', 'strip']) assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', `${name}.mjs`), 'utf8').trim().split('\n').at(-1), /^window\.ran = true;/, `${name}.mjs says at its end that it ran`);
});
test('whoever shares its corner hears where it stands, each time it comes or grows', async (t) => {
  const heard = []; const { strip } = paper(t, [LARGE], { onView: () => heard.push(strip.box()) });
  await strip.show(STEP); assert.deepEqual(heard.at(-1), strip.window().getBounds());
  await strip.show({ ...NEXT, how: ['One', 'Two', 'Three', 'Four'] }); assert.equal(heard.at(-1).height, 280);
  strip.game(OTHER); await moment(GONE); const before = heard.length; strip.game(GAME); assert.equal(heard.length, before + 1, 'back from another program');
});
test('the page gets the keys and the way from where the player is, or hears that there are ways', async (t) => {
  const { strip } = paper(t);
  const got = async (step) => { await strip.show({ ...STEP, ...step }); const { keys, way, elsewhere } = strip.window().news.findLast(([name]) => name === 'strip')[1].step; return { keys, way, elsewhere }; };
  const keys = [{ keys: 'F', action: 'Use it' }];
  assert.deepEqual(await got({ keys, way: 'Turn right.', ways: { Lorville: 'Turn right.' } }), { keys, way: 'Turn right.', elsewhere: false });
  assert.deepEqual(await got({ way: null, ways: { Lorville: 'Turn right.' } }), { keys: [], way: null, elsewhere: true });
  assert.deepEqual(await got({ way: null, ways: null }), { keys: [], way: null, elsewhere: false });
});

// --- Only while somebody plays. What stands in front comes from the reader: the game, another program, or null while it does not look ---
const GAME = { game: true, at: { x: 1280, y: 720 } };
const OTHER = { game: false, at: null };
const GONE = 450; // by then it has gone, if it goes at all

/** The strip with our own window, which the player can be in too. */
async function desk(t, { step = STEP, over = false, ...options } = {}) {
  const got = paper(t);
  const ours = new got.BrowserWindow({ width: 900, height: 600 }); // beside the corner, or as large as the screen
  if (over) ours.setBounds(main);
  if (step) await got.strip.show(step, options);
  return {
    ...got, seen: () => got.strip.window().isVisible(), log: () => got.strip.window().log(), looks: () => got.strip.window().looks,
    come: () => got.app.emit('browser-window-focus', {}, ours), leave: () => got.app.emit('browser-window-blur', {}, ours),
  };
}

test('it is there while the game is in front, goes when another program is, and stays when nobody looks', async (t) => {
  const { strip, seen, looks } = await desk(t);
  assert.ok(seen(), 'nobody has looked yet');
  strip.game(GAME);
  await moment(GONE);
  strip.game(OTHER);
  await moment(150);
  assert.ok(seen(), 'not at once');
  await moment(GONE);
  assert.ok(!seen());
  strip.game(GAME);
  assert.ok(seen(), 'but back at once');
  strip.game(OTHER);
  await moment(GONE);
  strip.game(null);
  assert.ok(seen(), 'the reader is off');
  await moment(GONE);
  assert.deepEqual(looks(), ['comes', 'goes', 'comes', 'goes', 'comes']);
});
test('on the way between our own window and the game nothing flickers', async (t) => {
  const { strip, come, leave, looks } = await desk(t);
  strip.game(OTHER);
  come();
  await moment(GONE);
  for (let i = 0; i < 3; i++) { leave(); await moment(120); strip.game(GAME); await moment(GONE); strip.game(OTHER); await moment(120); come(); await moment(GONE); }
  assert.deepEqual(looks(), ['comes'], 'it was there all the time');
});
test('while our own window covers the corner it is hidden at once, and comes back with the game, not on the way there', async (t) => {
  const { strip, come, leave, seen, looks } = await desk(t, { over: true });
  strip.game(GAME);
  come();
  assert.ok(!seen(), 'also when the reader has not noticed yet');
  strip.game(OTHER);
  leave();
  await moment(120);
  assert.ok(!seen());
  strip.game(GAME);
  assert.ok(seen());
  come();
  leave();
  assert.ok(seen(), 'too quick for the reader, so it says nothing');
  strip.game(OTHER);
  come();
  leave();
  strip.game(GAME);
  await moment(GONE);
  assert.ok(seen(), 'the moment without either was over long ago');
  assert.deepEqual(looks(), ['comes', 'goes', 'comes', 'goes', 'comes', 'goes', 'comes']);
});
test('from our own window to another program it goes too', async (t) => {
  const { strip, come, leave, seen } = await desk(t);
  strip.game(OTHER);
  come();
  await moment(GONE);
  assert.ok(seen(), 'our own window lies elsewhere');
  leave();
  await moment(GONE);
  assert.ok(!seen());
});
test('steps that come while another program is in front wait there, and only the last one is read, once, when it is in view', async (t) => {
  const { strip, seen, log } = await desk(t);
  strip.game(OTHER);
  await moment(GONE);
  await strip.show(NEXT, { speak: true });
  await strip.show({ ...NEXT, id: 'c', title: 'Fly away' }, { speak: true });
  await moment(GONE);
  assert.ok(!seen());
  assert.deepEqual(log(), ['Call your ship', 'Take off', 'Fly away']);
  strip.game(GAME);
  assert.ok(seen());
  strip.game(OTHER);
  strip.game(GAME);
  await strip.show({ ...NEXT, id: 'c', title: 'Fly away' }, { speak: true });
  await moment(GONE);
  assert.deepEqual(log(), ['Call your ship', 'Take off', 'Fly away', 'read']);
});
test('a step under our own window waits as well, and the one before is not read on', async (t) => {
  const { strip, come, leave, log } = await desk(t, { over: true, speak: true });
  const last = () => strip.window().news.at(-1)[0];
  strip.game(GAME);
  come();
  strip.game(OTHER);
  await moment(GONE);
  assert.equal(last(), 'read', 'the voice goes on there');
  await strip.show(NEXT, { speak: true });
  assert.equal(last(), 'quiet', 'this step is done');
  leave();
  strip.game(GAME);
  assert.deepEqual(log(), ['Call your ship', 'read', 'Take off', 'read']);
});
test('the voice does not follow the player to another program. Back in the game the page starts again if it was cut off', async (t) => {
  const { strip } = await desk(t, { speak: true });
  const said = () => strip.window().news.slice(1);
  strip.game(GAME);
  assert.deepEqual(said(), [['read', { volume: 1, again: false }]]);
  strip.game(OTHER);
  await moment(120);
  assert.equal(said().length, 1, 'it may be only a moment');
  await moment(GONE);
  assert.deepEqual(said().slice(1), [['quiet', undefined]]);
  await moment(GONE);
  strip.game(GAME);
  strip.game(null);
  assert.deepEqual(said().slice(2), [['read', { volume: 1, again: true }]], 'the page knows whether it had come to the end');
});
test('reading can be switched on and off while it is hidden', async (t) => {
  const { strip, log } = await desk(t);
  strip.game(OTHER);
  await moment(GONE);
  await strip.show(STEP, { speak: true });
  assert.deepEqual(log(), ['Call your ship']);
  await strip.show(STEP, { speak: false });
  strip.game(GAME);
  assert.deepEqual(log(), ['Call your ship']);
  await strip.show(STEP, { speak: true });
  assert.deepEqual(log(), ['Call your ship', 'read']);
});
test('the line after the last step waits until it is in view, and then stays for 8 seconds', async (t) => {
  const { strip, seen, come, leave, log } = await desk(t, { over: true });
  come();
  strip.game(OTHER);
  await moment(GONE);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const drawing = strip.show(null); // the last step was ticked off in our own window
  await new Promise(setImmediate);
  t.mock.timers.tick(20);
  await drawing;
  t.mock.timers.tick(3600000);
  leave();
  strip.game(GAME);
  assert.ok(seen());
  t.mock.timers.tick(5000);
  come();
  assert.ok(!seen());
  t.mock.timers.tick(3600000);
  leave();
  assert.ok(seen(), 'its time begins anew');
  t.mock.timers.tick(7900);
  assert.ok(seen());
  t.mock.timers.tick(200);
  assert.ok(!seen());
  strip.game(OTHER);
  strip.game(GAME);
  t.mock.timers.tick(20000);
  assert.ok(!seen(), 'once is enough');
  assert.deepEqual(log(), ['Call your ship', 'bye']);
});
test('a step that comes back while the line is there takes its place and stays', async (t) => {
  const { strip, seen } = await desk(t);
  strip.game(GAME);
  await strip.show(null);
  await strip.show(STEP);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.timers.tick(20000);
  assert.ok(seen());
});
test('with the game it comes above everything again: a game can put itself on top when it comes to the front', async (t) => {
  const { strip } = await desk(t);
  strip.game(GAME);
  strip.game(OTHER);
  await moment(GONE);
  const before = strip.window().raised;
  strip.game(GAME);
  assert.ok(strip.window().raised > before);
});
test('switched off it stays away, whatever is in front, and no window is opened for it', async (t) => {
  const { strip, windows } = await desk(t, { step: null });
  for (const front of [GAME, OTHER, null, GAME]) strip.game(front);
  await moment(GONE);
  assert.equal(strip.window(), null);
  assert.equal(windows.length, 1, 'only our own');
  await strip.show(STEP, { speak: true });
  strip.hide();
  for (const front of [OTHER, GAME, null]) { strip.game(front); await moment(GONE); assert.ok(!strip.window().isVisible()); }
  assert.deepEqual(strip.window().log(), ['Call your ship', 'read']);
});
test('while the next step takes its time to be drawn, the player can leave and come back all the same', async (t) => {
  const { strip, world, seen, looks } = await desk(t);
  world.slow = 600;
  strip.game(GAME);
  strip.show(NEXT);
  await moment();
  strip.game(OTHER);
  await moment(100);
  strip.game(GAME);
  await moment(GONE);
  assert.deepEqual(looks(), ['comes'], 'back in time');
  await moment(150);
  strip.show(STEP);
  await moment();
  strip.game(OTHER);
  await moment(GONE);
  assert.ok(!seen(), 'the old step is not left lying over the other program');
  await moment(300);
  assert.ok(!seen(), 'nor does the new one come up there');
  strip.show(NEXT);
  strip.game(GAME);
  assert.ok(!seen(), 'back in the game the old one does not flash up');
  await moment(700);
  assert.ok(seen());
});
test('it tells when the player cannot see a step, so that a key can answer in another way', async (t) => {
  for (const step of [STEP, null]) { // shown, or never yet
    const { strip, come, leave } = await desk(t, { step });
    assert.equal(strip.away(), false, 'nobody knows');
    strip.game(OTHER);
    assert.equal(strip.away(), true, 'in another program');
    come();
    assert.equal(strip.away(), !step, 'our own window lies beside it');
    leave();
    assert.equal(strip.away(), true);
    strip.game(GAME);
    assert.equal(strip.away(), false);
  }
  const { strip, come } = await desk(t, { over: true });
  strip.game(GAME);
  come();
  assert.equal(strip.away(), true, 'under our own window, which may show any of its pages');
});
test('closed by another program while it is hidden, it comes back hidden, and is there with the game', async (t) => {
  const { strip, windows } = await desk(t);
  strip.game(OTHER);
  await moment(GONE);
  strip.window().destroy();
  strip.game(OTHER);
  await moment(LONG);
  assert.equal(windows.length, 3, 'our own, the old one and a new one');
  assert.ok(!strip.window().isVisible());
  strip.game(GAME);
  assert.ok(strip.window().isVisible());
});
test('when the helper ends, the last word of the reader opens nothing any more', async (t) => {
  const { strip, app, windows } = await desk(t);
  strip.game(OTHER);
  app.emit('before-quit');
  strip.window().destroy();
  strip.game(null);
  await moment(LONG);
  assert.equal(strip.window(), null);
  assert.equal(windows.length, 2);
});

// --- What is on the card, with as much of a browser as its page asks for. Nothing is laid out here: a test says how high the card is ---
const UI = path.join(__dirname, '..', 'src', 'ui');
class Node {}
class Words extends Node { constructor(text) { super(); this.words = [text]; } }
class Element extends Node {
  kids = []; className = ''; style = { setProperty(name, value) { this[name] = value; } };
  constructor(name) { super(); this.localName = name; }
  append(kid) { this.kids.push(kid instanceof Node ? kid : new Words(kid)); }
  replaceChildren() { this.kids = []; }
  contains() { return false; }
  setAttribute(name, value) { this[name] = String(value); }
  get words() { return this.kids.flatMap((kid) => kid.words); }
  /** Everything in it with this name or this class. */
  all(what) { return this.kids.filter((kid) => kid instanceof Element).flatMap((kid) => [...([kid.localName, ...kid.className.split(' ')].includes(what) ? [kid] : []), ...kid.all(what)]); }
}
const says = (el) => el.words.join(' ').replace(/\s+/g, ' ').trim();
const caps = (el) => el.all('kbd').map(says);
const ROOM = { scale: 1, width: 420, wide: 546, height: 300, most: 500 };
const WALK = { n: 10, of: 50, title: 'Walk to the spaceport', how: ['Hold F and click.', 'Get off.', 'Go on.'], keys: [{ keys: 'F', action: 'Use it' }, { keys: 'Left Shift', action: 'Run' }], way: 'Turn right.', elsewhere: false };

let sheets = 0;
const aloud = []; // what the voice got. The page has only one, whatever test it is
const SPEECH = { getVoices: () => [DAVID], addEventListener() {}, cancel() {}, speak: (u) => { aloud.push(u.text); u.onend(); } };
/** The real page of the strip, one for each test. `fonts` are the letters it has to wait for. */
async function sheet(t, fonts = []) {
  const [root, html, heard, sizes] = [new Element('main'), new Element('html'), {}, []];
  const number = (name) => parseFloat(root.style[name] ?? html.style[name]);
  const page = {
    root, sizes, high: () => 100, // gets what `drawn` tells
    drawn: () => ({ letters: number('fontSize'), width: number('width'), actions: root.all('li').length - root.all('keys').flatMap((x) => x.all('li')).length, others: caps(root).includes('Left Shift') }),
    show: (step, more = {}) => heard.strip({ step, doneKey: 'Control+Alt+N', hideKey: 'Control+Alt+G', corner: 'bottom-left', turn: ++turn, fresh: true, room: ROOM, ...more }),
    read: (how = {}) => heard.read({ volume: 0, ...how }),
  };
  let turn = aloud.length = 0;
  Object.defineProperty(root, 'offsetWidth', { get: () => number('width') });
  root.getBoundingClientRect = () => ({ height: page.high(page.drawn()) });
  const world = {
    Node, window: { helper: { on: (name, fn) => { heard[name] = fn; }, panelSize: (...size) => sizes.push(size) } },
    document: { documentElement: html, fonts, activeElement: null, getElementById: () => root, createElement: (name) => new Element(name) },
    speechSynthesis: SPEECH, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
  };
  const before = Object.keys(world).map((name) => [name, globalThis[name]]);
  Object.assign(globalThis, world);
  t.after(() => { for (const [name, was] of before) if (was === undefined) delete globalThis[name]; else globalThis[name] = was; });
  await import(`${pathToFileURL(path.join(UI, 'strip.mjs'))}?${++sheets}`);
  return page;
}

test('a step says where you are, what to do, what is special at your place, which other keys there are, and how to go on', async (t) => {
  const { root, show } = await sheet(t);
  await show(WALK);
  assert.equal(says(root), 'STEP 10 of 50 Walk to the spaceport Hold F and click. Get off. Go on. PLACE Turn right. KEYS Left Shift Run Ctrl Alt N Done Ctrl Alt G Hide');
  assert.deepEqual(caps(root), ['F', 'Left Shift', 'Ctrl', 'Alt', 'N', 'Ctrl', 'Alt', 'G'], 'every key is drawn as one');
  const [{ value, max }] = root.all('progress');
  assert.deepEqual([value, max], [9, '50'], 'nine are done');
});
test('it leaves out what there is not: no word without a text beside it', async (t) => {
  const { root, show } = await sheet(t);
  await show({ ...WALK, keys: [], way: null }, { doneKey: '', hideKey: '' });
  assert.equal(says(root), 'STEP 10 of 50 Walk to the spaceport Hold F and click. Get off. Go on. Tick it off in the window');
  assert.deepEqual(caps(root), ['F'], 'a key in an action is drawn as one, also when the step does not list it');
  await show({ ...WALK, how: ['Get off.'], keys: [], way: null, elsewhere: true }, { doneKey: '' });
  assert.equal(says(root), 'STEP 10 of 50 Walk to the spaceport Get off. PLACE Pick your place in the window for more. Tick it off in the window Ctrl Alt G Hide');
  assert.equal(root.all('ol').length, 0, 'a single action needs no number');
});
test('an idea says why, and the key brings another one', async (t) => {
  const { root, show } = await sheet(t); const idea = { id: 'now:x', n: null, of: null, title: 'Take the job "Small haul"', why: 'Pays 30,000 aUEC.', how: ['Press F1 and open Contracts.', 'Track the job.'], keys: [], way: null, then: 'This card goes on.', idea: true };
  await show(idea); assert.equal(says(root).replaceAll('\u00a0', ' '), 'IDEA Take the job "Small haul" Press F1 and open Contracts. Track the job. WHY Pays 30,000 aUEC. NEXT This card goes on. Ctrl Alt N Another idea Ctrl Alt G Hide');
  await show(idea, { doneKey: '' }); assert.match(says(root), /NEXT This card goes on\. Ctrl Alt G Hide$/);
});
test('a number and what it counts stay on one line', async (t) => {
  const { root, show, read } = await sheet(t);
  await show({ ...WALK, how: ['Press 4 and wait 5 to 15 seconds.'], keys: [{ keys: '4', action: 'Medicine' }], way: 'About 265 aUEC each.' });
  assert.deepEqual(['do', 'way'].map((part) => root.all(part)[0].words.at(-1)), [' and wait 5\u00a0to 15\u00a0seconds.', 'About 265\u00a0aUEC each.']);
  await read();
  assert.deepEqual(aloud, ['Walk to the spaceport. Press 4 and wait 5 to 15 seconds. About 265 aUEC each.'], 'for the voice nothing changes');
});
test('after the last step it says so in one friendly line', async (t) => {
  const { root, show, read } = await sheet(t);
  await show(WALK);
  await show(null);
  assert.equal(says(root), 'That was the last step. You know your way around now.');
  await read();
  assert.deepEqual(aloud, [says(root)]);
});
test('of a long step the letters get smaller first, then it gets taller, then wider, and only then something is left out: the keys that no action names, then the last actions', async (t) => {
  const page = await sheet(t);
  const all = { actions: 3, others: true };
  for (const [whole, wanted] of [ // how high it is with everything in it, at 420 pixels and with letters of 15, and what becomes of it
    [200, { letters: 19, width: 420, ...all }], [250, { letters: 17.5, width: 420, ...all }], [270, { letters: 16, width: 420, ...all }], [300, { letters: 15, width: 420, ...all }], [500, { letters: 15, width: 420, ...all }],
    [650, { letters: 15, width: 546, ...all }], [700, { letters: 15, width: 546, actions: 3, others: false }], [800, { letters: 15, width: 546, actions: 2, others: false }], [9000, { letters: 15, width: 546, actions: 1, others: false }],
  ]) {
    page.high = (now) => whole * (now.letters / 15) * (420 / now.width) * (1 - (3 - now.actions) * 0.2 - (now.others ? 0 : 0.1));
    await page.show(WALK);
    const left = 3 - wanted.actions;
    assert.deepEqual(page.drawn(), wanted, `${whole} high`);
    assert.equal(/and (\d+) more in the window/.exec(says(page.root))?.[1], left ? String(left) : undefined);
    assert.deepEqual(page.sizes.splice(0).map(([, ...size]) => size), [[wanted.width, page.high(wanted) + 1]], 'the window hears once how large it came out');
  }
});
test('on a large screen the letters grow with it', async (t) => {
  const { show, drawn } = await sheet(t);
  await show(WALK, { room: { ...ROOM, scale: 1.5, width: 630 } });
  assert.equal(drawn().letters, 28.5);
});
test('it is measured with its own letters, so it waits for them, and of several steps that come meanwhile only the newest is drawn', async (t) => {
  const letters = Promise.withResolvers();
  const { root, show, sizes, read } = await sheet(t, [{ load: () => letters.promise }, { load: async () => { throw new Error('there is no such font'); } }]);
  const drawing = [show(WALK), show({ ...WALK, title: 'Take off' })];
  await turnOver();
  assert.deepEqual([says(root), sizes], ['', []]);
  letters.resolve();
  await Promise.all(drawing);
  assert.match(says(root), /Take off/);
  assert.deepEqual(sizes.map(([turn]) => turn), [2]);
  await read();
  assert.match(aloud[0], /^Take off\./);
});
test('it reads the title, the actions and the way aloud, and again only what was cut off', async (t) => {
  const { show, read } = await sheet(t);
  await show(WALK);
  await read();
  assert.deepEqual(aloud, ['Walk to the spaceport. Hold F and click. Get off. Go on. Turn right.']);
  await read({ again: true });
  assert.equal(aloud.length, 1, 'it was read to its end');
  await show({ ...WALK, way: null, elsewhere: true });
  await read({ again: true });
  assert.match(aloud[1], /Go on\. Pick your place in the window for more\.$/);
});
test('in a lower corner the line below the card has a pixel of air, or it is lost where Windows scales by 110, 135 or 175 %', async (t) => {
  const page = await sheet(t);
  await page.show(WALK, { corner: 'bottom-left' });
  assert.deepEqual(page.sizes, [[1, 420, 101]], 'the window is that much higher than the card');
  assert.match(fs.readFileSync(path.join(UI, 'strip.css'), 'utf8'), /^\.bottom \{ position: fixed; bottom: 1px; \}/m);
});
test('the card looks like the panel, which can stand right above it: the same colors, the same letters and the cut corner', () => {
  const [page, strip, panel] = ['strip.html', 'strip.css', 'looks/slim.css'].map((name) => fs.readFileSync(path.join(UI, name), 'utf8'));
  assert.deepEqual(page.match(/[\w./-]+\.css/g), ['strip.css'], 'nothing of the big window gets in');
  const colors = (css) => css.match(/#[0-9a-f]{3,8}\b|rgb\(\d+ \d+ \d+/g);
  assert.deepEqual(colors(strip).filter((color) => !colors(panel).includes(color)), []);
  for (const part of [/@font-face \{[^}]*\}/, /corner-shape: [^;]*bevel[^;]*/]) assert.equal(part.exec(strip)?.[0], part.exec(panel)[0]);
});

// --- Reading aloud ---
const DAVID = { name: 'David', lang: 'en-US', localService: true, default: false };
const HAZEL = { name: 'Hazel', lang: 'en-GB', localService: true, default: true };
const HEDDA = { name: 'Hedda', lang: 'de-DE', localService: true, default: true };
const ONLINE = { name: 'Aria Online', lang: 'en-US', localService: false, default: true };
const turnOver = () => new Promise((r) => setTimeout(r, 5));

let copies = 0;
/** The real module with a stand-in for the voices of Windows. `late` hands out the list a moment after the first question, as Windows does. */
async function voices(list, { late = false } = {}) {
  const log = [];
  const heard = new Set();
  let known = late ? [] : list;
  const synth = {
    getVoices: () => known,
    addEventListener: (event, fn) => { if (event === 'voiceschanged') heard.add(fn); },
    cancel: () => { log.push('stop'); },
    speak: (u) => { log.push(u); },
  };
  const before = [globalThis.speechSynthesis, globalThis.SpeechSynthesisUtterance];
  globalThis.speechSynthesis = synth;
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  const lib = await import(`${pathToFileURL(path.join(__dirname, '..', 'src', 'ui', 'lib', 'speak.mjs'))}?${++copies}`);
  const arrive = async (some = null) => { known = some ?? list; for (const fn of heard) fn(); await turnOver(); };
  return { ...lib, log, said: () => log.filter((x) => x !== 'stop'), arrive, done: () => { [globalThis.speechSynthesis, globalThis.SpeechSynthesisUtterance] = before; } };
}

test('it reads with an English voice of this computer, the one chosen in Windows first, never with an online one', async () => {
  for (const [list, name] of [[[ONLINE, HEDDA, DAVID], 'David'], [[DAVID, HAZEL], 'Hazel'], [[HEDDA, DAVID], 'David']]) {
    const v = await voices(list);
    v.speak('Open the door.');
    await turnOver();
    assert.equal(v.said()[0].voice.name, name);
    assert.equal(v.said()[0].rate ?? 1, 1);
    assert.equal(v.canSpeak(), true);
    v.done();
  }
});
test('without an English voice on this computer it says so and stays silent', async () => {
  const v = await voices([ONLINE, HEDDA]);
  assert.equal(await v.speak('Open the door.'), false);
  assert.deepEqual(v.said(), []);
  assert.equal(v.canSpeak(), false);
  v.done();
});
test('without any voice at all it gives up after a while instead of waiting forever', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const v = await voices([]);
  const reading = v.speak('Open the door.');
  t.mock.timers.tick(10000);
  assert.equal(await Promise.race([reading, new Promise((r) => { setImmediate(() => setImmediate(() => r('still waiting'))); })]), false);
  assert.equal(v.canSpeak(), false);
  v.done();
});
test('a list that comes in empty first is not the answer yet', async () => {
  const v = await voices([DAVID], { late: true });
  v.speak('Open the door.');
  await v.arrive([]);
  assert.equal(v.canSpeak(), true);
  await v.arrive();
  assert.deepEqual(v.said().map((u) => u.text), ['Open the door.']);
  v.done();
});
test('the first text waits for the list of voices', async () => {
  const v = await voices([DAVID], { late: true });
  assert.equal(v.canSpeak(), true, 'not known yet is not a no');
  v.speak('Open the door.');
  await turnOver();
  assert.equal(v.said().length, 0);
  await v.arrive();
  assert.deepEqual(v.said().map((u) => u.text), ['Open the door.']);
  v.done();
});
test('a new text stops the old one, and of two that wait only the last is read', async () => {
  const v = await voices([DAVID], { late: true });
  v.speak('One.');
  v.speak('Two.');
  await v.arrive();
  assert.deepEqual(v.said().map((u) => u.text), ['Two.']);
  v.log.length = 0;
  v.speak('Three.');
  await turnOver();
  assert.equal(v.log[0], 'stop');
  assert.equal(v.log.at(-1).text, 'Three.');
  v.done();
});
test('quiet stops the reading, also one that has not started', async () => {
  const v = await voices([DAVID], { late: true });
  v.speak('One.');
  v.quiet();
  await v.arrive();
  assert.deepEqual(v.said(), []);
  v.done();
});
test('a name that the Windows voices say wrong is spelled the way it sounds', async () => {
  const v = await voices([DAVID]);
  v.speak(['Ride to Lorville', "Leave by Lorville's gates.", 'Fly to Nyx']);
  await turnOver();
  assert.equal(v.said()[0].text, "Ride to Lorvill. Leave by Lorvill's gates. Fly to Nix.");
  v.done();
});
test('quiet leaves the other window alone: it may have just begun with the next step', async () => {
  const v = await voices([DAVID]);
  v.quiet();
  assert.deepEqual(v.log, [], 'nothing of this window is being read');
  v.speak('One.');
  await turnOver();
  v.log.length = 0;
  v.quiet();
  v.quiet();
  assert.deepEqual(v.log, ['stop'], 'once is enough');
  v.speak('Two.');
  await turnOver();
  v.said()[0].onend();
  v.log.length = 0;
  v.quiet();
  assert.deepEqual(v.log, [], 'it was read to the end');
  v.done();
});
test('it tells when the text was read to the end, or not', async () => {
  const v = await voices([DAVID]);
  const whole = v.speak('One.');
  await turnOver();
  v.said()[0].onend();
  assert.equal(await whole, true);
  const cut = v.speak('Two.');
  await turnOver();
  v.said()[1].onerror({ error: 'interrupted' });
  assert.equal(await cut, false);
  v.done();
});
test('several texts are read as sentences of their own, and nothing at all is not read', async () => {
  const v = await voices([DAVID]);
  v.speak(['Call your ship', 'Walk to the lift.', '', null, 'Ready?', ' Go up ']);
  await turnOver();
  assert.equal(v.said()[0].text, 'Call your ship. Walk to the lift. Ready? Go up.');
  for (const nothing of ['', '  ', null, undefined, [], ['', null]]) assert.equal(await v.speak(nothing), false);
  assert.equal(v.said().length, 1);
  v.done();
});
test('the volume can be turned down to nothing', async () => {
  const v = await voices([DAVID]);
  v.speak('One.');
  await turnOver();
  v.speak('Two.', { volume: 0 });
  await turnOver();
  assert.deepEqual(v.said().map((u) => u.volume), [1, 0]);
  v.done();
});
test('where there is no speech at all, nothing breaks', async () => {
  const lib = await import(`${pathToFileURL(path.join(__dirname, '..', 'src', 'ui', 'lib', 'speak.mjs'))}?${++copies}`);
  assert.equal(lib.canSpeak(), false);
  assert.equal(await lib.speak('Open the door.'), false);
  lib.quiet();
});

// --- Moved by hand ---
test('where it was put is kept as a share of the screen, so it stays on the screen when it grows, and on another one', () => {
  const whole = { x: 0, y: 0, width: 2560, height: 1440 }; const size = { width: 420, height: 440 };
  assert.deepEqual(shareOf({ x: 2140, y: 1000, ...size }, whole), { x: 1, y: 1 });
  assert.deepEqual(placeAt({ x: 1, y: 1 }, { width: 420, height: 640 }, whole), { x: 2140, y: 800 });
  assert.deepEqual(placeAt({ x: 1, y: 1 }, size, { x: -1920, y: 0, width: 1920, height: 1080 }), { x: -420, y: 640 });
  assert.deepEqual(shareOf({ x: -500, y: 5000, ...size }, whole), { x: 0, y: 1 }, 'half off the screen it comes back onto it');
  assert.deepEqual(placeAt({ x: 0.5, y: 0.5 }, { width: 420, height: 2000 }, whole), { x: 1070, y: 0 }, 'what is too tall begins at the top');
});
/** With screens that have a taskbar and all of their height. */
const FULL = { ...LARGE, bounds: { x: LARGE.workArea.x, y: LARGE.workArea.y, width: LARGE.workArea.width, height: LARGE.workArea.height + 48 } };
test('while the player moves it the card takes the mouse, wherever they are, and gives it back afterwards', async (t) => {
  const placed = []; const { strip } = paper(t, [FULL], { onPlaced: (at) => placed.push(at) });
  strip.game({ game: false }); // from Settings, without the game
  await strip.move(STEP, { corner: 'bottom-left' });
  const w = strip.window(); const last = (name) => w.told.filter(([n]) => n === name).at(-1)[1];
  assert.deepEqual([w.shown, w.takes, w.loose, last('mouse'), w.focused, strip.moves()], [true, true, true, false, 1, true]);
  assert.equal(w.news.at(-1)[1].moves, true, 'the card says so');
  w.setBounds({ ...w.getBounds(), x: 1000, y: 300 }); w.emit('moved');
  await strip.move(NEXT, { corner: 'bottom-left' });
  assert.deepEqual([w.getBounds().x, w.focused], [1000, 1], 'a new step meanwhile stays under the hand');
  strip.settle();
  assert.deepEqual([w.shown, w.takes, w.loose, last('mouse'), strip.moves(), placed.length], [false, false, false, true, false, 1]);
  assert.deepEqual(placed[0], shareOf({ x: 1000, y: 300, width: 420, height: 240 }, FULL.bounds));
  strip.game({ game: true });
  await strip.show(STEP, { corner: 'bottom-left', at: placed[0] });
  assert.deepEqual([w.shown, w.getBounds().x, w.focused], [true, 1000, 1]);
  strip.settle(); assert.equal(placed.length, 1, 'and there is nothing left to let go of');
});
test('dragged onto another screen it stays there under the hand, and its place counts on that one', async (t) => {
  const side = { ...FINE, bounds: FINE.workArea }; const placed = []; const { strip } = paper(t, [side, FULL], { onPlaced: (at) => placed.push(at) });
  await strip.move(STEP, { corner: 'top-left', display: side.id });
  const w = strip.window(); const x = FULL.bounds.x + 500; for (const _ of 'ab') w.setBounds({ x, y: FULL.bounds.y + 100, width: 420, height: 240 }); const box = w.getBounds(); w.emit('moved');
  await strip.move(NEXT, { corner: 'top-left', display: side.id }); assert.ok(Math.abs(w.getBounds().x - x) < 2, String(w.getBounds().x));
  strip.settle(); assert.deepEqual(placed, [shareOf(box, FULL.bounds)]);
});
test('Enter or a click elsewhere lets go of it, and a card nobody has moved stays in its corner', async (t) => {
  const placed = []; const { strip } = paper(t, [FULL], { onPlaced: (at) => placed.push(at) });
  await strip.move(STEP, { corner: 'top-left' });
  const w = strip.window(); w.emit('blur'); assert.equal(strip.moves(), true, 'Windows takes the keyboard away for a moment');
  w.webContents.emit('before-input-event', {}, { type: 'keyDown', key: 'Enter' }); assert.deepEqual([strip.moves(), placed], [false, [null]]);
  await strip.move(STEP, { corner: 'top-left' }); await moment(520); w.emit('blur'); assert.deepEqual([strip.moves(), placed], [false, [null, null]]);
});
test('pictures of the screen show it or not, as the player wants', async (t) => {
  let veiled = false; const opened = []; const { strip } = paper(t, [FULL], { veiled: () => veiled, onOpen: (w) => opened.push(w) });
  await strip.show(STEP); const w = strip.window(); const seen = () => w.told.filter(([n]) => n === 'picture').map(([, on]) => on);
  assert.deepEqual([seen(), opened], [[false], [w]]);
  veiled = true; strip.veil(); assert.deepEqual(seen(), [false, true]);
});
