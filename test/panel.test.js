'use strict';
// The window of the panel over the game, with a stand-in for Electron: a window that is only numbers, and a page that answers after a moment.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const moment = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const LARGE = { id: 1, scaleFactor: 1, bounds: { x: 0, y: 0, width: 2560, height: 1440 }, workArea: { x: 0, y: 0, width: 2560, height: 1392 } };
const SECOND = { id: 2, scaleFactor: 1.5, bounds: { x: 2560, y: 0, width: 1920, height: 1080 }, workArea: { x: 2560, y: 0, width: 1920, height: 1040 } };
const MOUSE = { x: 800, y: 600 };
const CARGO = { id: 'commodity|agricium', kind: 'commodity', name: 'Agricium' };
const TIMER = { kind: 'timer', timers: [{ text: 'Refinery', until: 1, late: false }] };

function paper(t, options = {}) {
  const [app, ipcMain] = [new EventEmitter(), new EventEmitter()];
  const at = (p) => [LARGE, SECOND].find(({ bounds: b }) => p.x >= b.x && p.x < b.x + b.width) ?? LARGE;
  const windows = [];
  const world = { slow: 5, width: 400, height: () => 150, named: false, broken: 0, half: 0 }; // the height at the scale of the screen where the window is. broken, half: how often the page does not load, or only a part of it
  class BrowserWindow extends EventEmitter {
    constructor(given) {
      super();
      Object.assign(this, { given, b: { x: 0, y: 0, width: given.width, height: given.height }, told: [], cards: [], shown: false, seen: [] });
      const answer = ({ turn }) => ipcMain.emit('panel-size', { sender: this.webContents }, { turn, width: world.width, height: world.height(at(this.b).scaleFactor), named: world.named });
      const send = (_, name, data) => { this.cards.push(data); setTimeout(answer, world.slow, data); };
      this.webContents = Object.assign(new EventEmitter(), { send, executeJavaScript: async () => world.half-- <= 0, setWindowOpenHandler() {}, session: { setPermissionRequestHandler() {}, setPermissionCheckHandler() {} } });
      windows.push(this);
    }

    async loadURL(url) { this.url = url; await moment(2); if (world.broken-- > 0) throw new Error('ERR_FAILED (-2)'); }
    destroy() { this.shown = false; this.emit('closed'); }
    /** On the way to a screen with another scale, Windows stretches a window once. */
    setBounds(b) { if (this.shown && at(b) !== at(this.b)) this.seen.push(at(b).id); const by = at(b).scaleFactor / at(this.b).scaleFactor; this.b = { ...b, width: Math.round(b.width * by), height: Math.round(b.height * by) }; }
    getBounds() { return { ...this.b }; }
    showInactive() { this.shown = true; }
    hide() { this.shown = false; }
    setIgnoreMouseEvents(...how) { this.told.push(['mouse', ...how]); }
    setContentProtection(...how) { this.told.push(['picture', ...how]); }
    setAlwaysOnTop(...how) { this.told.push(['top', ...how]); }
  }
  const screen = { screenToDipPoint: (p) => p, getAllDisplays: () => [LARGE, SECOND], getDisplayNearestPoint: at, getDisplayMatching: at };
  const files = ['electron', '../src/hover/panel', '../src/strip'].map((name) => require.resolve(name));
  const before = files.map((file) => require.cache[file]);
  for (const file of files) delete require.cache[file];
  require.cache[files[0]] = { id: files[0], filename: files[0], loaded: true, exports: { app, screen, ipcMain, BrowserWindow } };
  const gone = [];
  const panel = require('../src/hover/panel').createPanel({ preload: 'preload.js', onGone: () => gone.push(Date.now()), ...options });
  files.forEach((file, i) => { if (before[i]) require.cache[file] = before[i]; else delete require.cache[file]; });
  t.after(() => panel.hide(true));
  return { panel, app, windows, world, gone, win: () => windows[0] };
}

test('around the card the game shows through, and the window takes no mouse, no keyboard and no part in the pictures of the reader', async (t) => {
  const { panel, win } = paper(t);
  await panel.show(CARGO, MOUSE);
  const { given, told, url, shown } = win();
  const { transparent, backgroundColor, frame, thickFrame, hasShadow, roundedCorners, focusable, show } = given;
  assert.deepEqual({ transparent, backgroundColor, frame, thickFrame, hasShadow, roundedCorners, focusable, show }, { transparent: true, backgroundColor: '#00000000', frame: false, thickFrame: false, hasShadow: false, roundedCorners: false, focusable: false, show: false });
  assert.deepEqual(told.toSorted(), [['mouse', true], ['picture', true], ['top', true, 'screen-saver']]);
  assert.match(url, /\/ui\/panel\.html$/);
  assert.equal(shown, true);
});
test('that its page did not come any more because the helper ends, is no fault', async (t) => {
  const { mock: said } = t.mock.method(console, 'error', () => {});
  const { panel, app, world } = paper(t);
  world.broken = 1;
  const coming = panel.show(CARGO, MOUSE);
  app.emit('before-quit');
  assert.deepEqual([await coming, said.callCount()], [false, 0]);
});
test('a page that did not come, or only a part of it, is opened again for the next card, and whoever asked for this one hears of it', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const what of ['broken', 'half']) for (const card of [CARGO, TIMER]) {
    const { panel, windows, world } = paper(t);
    world[what] = 1;
    assert.equal(await Promise.race([panel.show(card, MOUSE), moment(200)]), false, `${what}: the next look at the same thing asks again`);
    assert.notEqual(await Promise.race([panel.show(CARGO, MOUSE), moment(200).then(() => false)]), false, `${what}: a ${card.kind} that nobody saw keeps no other card away`);
    assert.deepEqual(windows.map((w) => w.shown), [false, true], what);
  }
});
test('a card in a corner stays clear of the step of the guide, also of one that comes while the card is drawn, or later, or grows', async (t) => {
  const { panel, win } = paper(t); let step = null; const now = (box) => { step = box; panel.clear(); };
  const timer = () => panel.show(TIMER, MOUSE, null, { corner: 'top-right', display: 1, step: () => step }); const free = { x: 2136, y: 24, width: 400, height: 150 }; const usual = { x: 2116, y: 24, width: 420, height: 240 };
  now(usual); now(null); // no card yet
  await timer(); assert.deepEqual(win().b, free);
  now(usual); assert.deepEqual(win().b, { ...free, y: 276 }, 'later');
  now({ ...usual, height: 300 }); assert.deepEqual(win().b, { ...free, y: 336 }, 'grown');
  now({ ...usual, x: 4676 }); assert.deepEqual(win().b, free, 'that one is on the other screen');
  panel.hide(true); now(null); const drawn = timer(); await moment(2); now(usual); await drawn; assert.deepEqual(win().b, { ...free, y: 276 }, 'while the card is drawn');
  panel.hide(true); await panel.show({ ...CARGO, stays: 12000 }, MOUSE); const beside = win().b;
  now({ x: 0, y: 0, width: 2560, height: 1440 }); assert.deepEqual(win().b, beside, 'a card beside the mouse stays there');
});
test('with each card goes what the panel looks like at that moment', async (t) => {
  let look = 'price';
  const { panel, win } = paper(t, { look: () => look });
  await panel.show(CARGO, MOUSE);
  look = 'drawing';
  await panel.show(CARGO, MOUSE);
  assert.deepEqual(win().cards.map((c) => [c.card.name, c.look]), [['Agricium', 'price'], ['Agricium', 'drawing']]);
  const { panel: plain, win: of } = paper(t);
  await plain.show(CARGO, MOUSE);
  assert.deepEqual([of().cards[0].look, of().cards[0].hint], ['slim', null]);
});
test('of cards that come quickly one after the other the page is asked for each, and only the newest is put in its place', async (t) => {
  const { panel, win, world } = paper(t);
  await panel.show(TIMER, MOUSE, null, { corner: 'top-left', display: 1, step: null });
  world.slow = 20;
  const first = panel.show({ ...CARGO, stays: 12000 }, MOUSE);
  await moment(5);
  world.height = () => 333;
  await Promise.race([Promise.all([first, panel.show({ ...CARGO, stays: 12000, name: 'Gold' }, MOUSE)]), moment(100)]);
  assert.deepEqual(win().cards.map((c) => c.turn), [1, 2, 3]);
  assert.equal(win().b.height, 333);
});
test('at 175 % a card is a tiny bit larger than it should be, and the window does not grow for that', async (t) => {
  const { panel, win, world } = paper(t);
  [world.width, world.height] = [400.00003, () => 150.002];
  await panel.show(CARGO, MOUSE);
  assert.deepEqual([win().b.width, win().b.height], [400, 150]);
  world.height = () => 150.3;
  await panel.show(CARGO, MOUSE);
  assert.equal(win().b.height, 151);
});
test('a card for a screen with another scale is measured over there, where its lines may break elsewhere, and the old one does not jump along', async (t) => {
  const { panel, win, world } = paper(t);
  world.height = (scale) => (scale === 1.5 ? 170 : 150);
  await panel.show(CARGO, MOUSE);
  await panel.show({ ...CARGO, id: 'commodity|gold' }, { x: 3000, y: 300 });
  assert.deepEqual([win().b.width, win().b.height, win().seen, win().shown], [400, 170, [], true]);
  await panel.show(CARGO, MOUSE);
  assert.deepEqual([win().b.width, win().b.height, win().seen, win().shown], [400, 150, [], true]);
});
test('a card that the page can not draw takes away the one before, and whoever asked for it hears of it', async (t) => {
  const { panel, win, world } = paper(t);
  await panel.show(CARGO, MOUSE);
  [world.width, world.height] = [0, () => 0]; // its stylesheet is not to be had
  assert.equal(await panel.show({ ...CARGO, id: 'commodity|gold' }, MOUSE), false, 'the next look at the same thing asks again');
  assert.equal(win().shown, false);
  [world.width, world.height] = [400, () => 150];
  assert.notEqual(await panel.show({ ...CARGO, id: 'commodity|gold' }, MOUSE), false);
  assert.equal(win().shown, true);
});

// --- The word about the key ---
test('only a card that comes by itself asks for the key that shows the rest, and says whether it was up already', async (t) => {
  const asked = [];
  const { panel, win } = paper(t, { hint: (again) => { asked.push(again); return 'Ctrl + Alt + K'; } });
  await panel.show(CARGO, MOUSE);
  await panel.show({ ...CARGO, stats: [] }, MOUSE); // the slower facts
  await panel.show({ ...CARGO, id: 'commodity|gold' }, MOUSE);
  panel.hide();
  await panel.show({ ...CARGO, id: 'commodity|gold' }, MOUSE);
  assert.deepEqual(asked, [false, true, false, false]);
  assert.deepEqual(win().cards.map((c) => c.hint), Array(4).fill('Ctrl + Alt + K'));
  for (const card of [{ ...CARGO, stays: 12000 }, { kind: 'note', name: 'Hover panel on' }, { kind: 'list', rows: [], more: 0, stays: 12000 }]) await panel.show(card, MOUSE);
  assert.equal(asked.length, 4);
  assert.deepEqual(win().cards.slice(4).map((c) => c.hint), [null, null, null]);
});
test('only a card on which the key stands is one that has named it, and that once, although its slower facts come later', async (t) => {
  let named = 0;
  const { panel, world } = paper(t, { hint: () => 'Ctrl + Alt + K', onNamed: () => { named++; } });
  await panel.show(CARGO, MOUSE);
  assert.equal(named, 0, 'it has nothing more to show');
  world.named = true;
  for (const stats of [[1], [1, 2]]) await panel.show({ ...CARGO, stats }, MOUSE);
  assert.equal(named, 1);
  await panel.show({ ...CARGO, id: 'commodity|gold' }, MOUSE);
  assert.equal(named, 2);
});
test('a card that a timer keeps away is not one of those that named the key', async (t) => {
  const asked = [];
  const { panel } = paper(t, { hint: (again) => { asked.push(again); return null; } });
  await panel.show(TIMER, MOUSE);
  assert.equal(await panel.show(CARGO, MOUSE), false);
  assert.deepEqual(asked, []);
});

// --- A sample for the choice in Settings ---
test('a sample stands in a corner of the screen it is meant for, stays its time and goes by itself, as closed as a card that came by itself', async (t) => {
  const asked = [];
  const { panel, win, gone } = paper(t, { hint: () => { asked.push(1); return 'Ctrl + Alt + K'; } });
  await panel.show(TIMER, MOUSE); // somebody who tries the looks wants to see them now
  await panel.show(CARGO, MOUSE, null, { corner: 'top-right', display: 2, step: null, stays: 400 });
  assert.deepEqual(win().b, { x: 2560 + 1920 - 24 - 400, y: 24, width: 400, height: 150 });
  assert.deepEqual([win().cards.at(-1).card, win().cards.at(-1).hint, asked], [CARGO, null, []]);
  panel.hide(); // the mouse moving on does not take it away
  assert.equal(win().shown, true);
  await moment(500);
  assert.deepEqual([win().shown, gone.length], [false, 1]);
});

test('how large the panel writes and how much it says go along with every card, as Settings has them at that moment', async (t) => {
  let now = {};
  const { panel, win } = paper(t, { wears: () => now });
  await panel.show(CARGO, MOUSE);
  now = { letters: 19 / 16, full: true };
  await panel.show(CARGO, MOUSE);
  assert.deepEqual(win().cards.map(({ letters, full }) => [letters, full]), [[undefined, undefined], [19 / 16, true]]);
});

test('a card that came by itself can stand in a corner as well, and still goes when the mouse moves on', async (t) => {
  const { panel, win } = paper(t);
  await panel.show(CARGO, MOUSE, null, { corner: 'top-left', display: 1, step: () => null });
  assert.deepEqual([win().getBounds().x, win().getBounds().y, win().shown], [24, 24, true]);
  panel.hide();
  assert.equal(win().shown, false);
});
test('pictures of the screen show it or not, as the player wants', async (t) => {
  let veiled = false; const opened = []; const { panel, win } = paper(t, { veiled: () => veiled, onOpen: (w) => opened.push(w) });
  panel.veil(); await panel.show(CARGO, MOUSE); const seen = () => win().told.filter(([n]) => n === 'picture').map(([, on]) => on);
  assert.deepEqual([seen(), opened.length], [[false], 1]); veiled = true; panel.veil(); assert.deepEqual(seen(), [false, true]);
});
test('a card that is up makes room for the mouse when that goes on over the thing, and is not drawn anew', async (t) => {
  const { panel, win } = paper(t);
  const name = { x: 700, y: 560, w: 180, h: 20 };
  assert.equal(panel.keep(MOUSE, name), false, 'nothing is up');
  await panel.show(CARGO, MOUSE, name);
  const was = win().getBounds();
  assert.equal(panel.keep({ x: 790, y: 575 }, name), false);
  assert.deepEqual(win().getBounds(), was);
  const under = { x: was.x + 30, y: was.y + 30 };
  assert.equal(panel.keep(under, name), true);
  const is = win().getBounds();
  assert.ok(under.x < is.x || under.x > is.x + is.width || under.y < is.y || under.y > is.y + is.height, JSON.stringify(is));
  assert.deepEqual([is.width, is.height, win().cards.length, win().shown], [was.width, was.height, 1, true]);
  panel.hide(true);
  assert.equal(panel.keep(under, name), false);
  await panel.show(CARGO, MOUSE, name, { corner: 'top-right', display: 1 });
  const corner = win().getBounds();
  panel.keep({ x: corner.x + 5, y: corner.y + 5 }, name);
  assert.deepEqual(win().getBounds(), corner, 'who wants it in a corner has it there');
});
