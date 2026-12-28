'use strict';
const { app, BrowserWindow, screen, ipcMain } = require('electron');
const { placeCard, mayStay } = require('./place');
const { placeStrip } = require('../strip');
const { load, lock } = require('../bridge');
const STAYS = { page: 9000, timer: 12000 }; // what was read off a page takes longer to look through
const whole = (px) => Math.ceil(px - 0.01); // where Windows scales by 175 % a card of 400 measures 400.00003
/** How long a card stays although the mouse moves on. Null: it came by itself, and stays as long as the mouse is on the thing. A note says its one thing and goes. */
const staysFor = (card) => card.stays ?? (card.kind === 'note' ? Math.max(1600, card.name.length * 55) : STAYS[card.kind] ?? null);

/**
 * The small window over the game. It never takes the mouse or the keyboard, so the game keeps both. `onGone` hears when a card goes by itself.
 * `look` says what the cards look like. `hint` gives the key that a card which came by itself names for the rest, or null. It hears whether that card was up already.
 * `veiled` says whether pictures of the screen leave the panel out, and `onOpen` hears of each new window.
 * Not every card has more to show, and `onNamed` hears of one on which the key can be read, once.
 */
function createPanel({ preload, quiet = false, onGone = () => {}, look = () => 'slim', wears = () => ({}), hint = () => null, onNamed = () => {}, veiled = () => true, onOpen = () => {} }) {
  let win = null;
  let ready = null;
  let turn = 0;
  let up = null; // id of the card that is up
  let told = false; // and whether it has named the key
  let aside = null; // says where a card in a corner stands, clear of the guide's step
  let drawn = null; // and where one beside the mouse stands: its size, and the name it leaves in view
  let leaving = false; // while the helper ends, a page that no longer comes is no fault
  const waiting = new Map(); // turn -> what to do once its size is known

  app.on('before-quit', () => { leaving = true; });

  ipcMain.on('panel-size', (event, { turn: t, width, height, named }) => {
    if (event.sender !== win?.webContents) return;
    waiting.get(t)?.({ width: whole(width), height: whole(height), named });
    waiting.delete(t);
  });

  function open() {
    if (ready) return ready;
    win = new BrowserWindow({
      width: 380, height: 200, show: false, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true,
      hasShadow: false, roundedCorners: false, thickFrame: false, transparent: true, backgroundColor: '#00000000', title: 'Hauler\'s Handbook panel', webPreferences: { preload, sandbox: true, contextIsolation: true, backgroundThrottling: false },
    });
    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setContentProtection(veiled());
    onOpen(win);
    lock(win.webContents);
    win.on('closed', () => { win = null; ready = null; });
    win.webContents.on('render-process-gone', () => win?.destroy()); // the next card opens a new one
    ready = load(win, 'panel.html');
    return ready;
  }

  let held = 0; // until then only another card takes this one away, not the mouse moving on
  let alarm = 0; // until then a timer or what was read off a page has the panel for itself. Whoever plays rests the mouse on something all the time
  function hide(now = false) { if (!now && Date.now() < held) return; held = 0; up = aside = drawn = null; turn++; win?.hide(); }

  const inDip = (name, { scaleFactor }) => name && { ...screen.screenToDipPoint({ x: name.x, y: name.y }), w: name.w / scaleFactor, h: name.h / scaleFactor, own: name.own };

  return {
    open, hide,
    /** The mouse went on over the thing whose card is up. That stays where it is, unless it is in the way there. Says whether it had to go elsewhere. */
    keep(cursor, name = null) {
      if (!win || !drawn) return false;
      const at = screen.screenToDipPoint(cursor);
      const display = screen.getDisplayNearestPoint(at);
      const [text, is] = [inDip(name, display), win.getBounds()];
      if (screen.getDisplayMatching(is).id !== display.id || mayStay({ panel: is, at, name: text, before: drawn.name, aims: cursor.aims })) return false;
      const { x, y } = placeCard({ at, size: drawn.size, area: display.bounds, name: text, aims: cursor.aims });
      win.setBounds({ x: Math.round(x), y: Math.round(y), ...drawn.size });
      drawn.name = text;
      return true;
    },
    /** The guide's step came into view or was drawn anew: a card in the same corner makes room. */
    clear() { if (win && aside) win.setBounds(aside()); },
    /**
     * Draws a card beside the mouse, or where `placeCard` says. `cursor` and `name` are in real screen pixels, as the reader sends them.
     * With `corner` it stands there instead: { corner, display, step, stays }, `step` says where the guide's step is, and `stays` for a sample, which shows a card as it comes by itself.
     * Says false if a timer or a page has the panel for itself, or if the page did not come or can not draw it.
     */
    async show(card, cursor, name = null, corner = null) {
      const stays = corner?.stays ?? staysFor(card);
      if (Date.now() < alarm && !stays) return false;
      const mine = ++turn;
      const again = !!up && up === card.id; // the same one, with its slower facts
      up = card.id ?? null;
      told &&= again;
      held = stays ? Date.now() + stays : 0;
      alarm = STAYS[card.kind] ? Date.now() + STAYS[card.kind] / 2 : 0;
      try { await open(); } catch (err) { if (!leaving) console.error('panel:', err); win?.destroy(); if (mine === turn) { hide(true); alarm = 0; } return false; } // the next card opens a new one
      if (mine !== turn) return;
      const at = screen.screenToDipPoint(cursor);
      const display = (corner && screen.getAllDisplays().find((d) => d.id === corner.display)) ?? screen.getDisplayNearestPoint(at);
      if (screen.getDisplayMatching(win.getBounds()).scaleFactor !== display.scaleFactor) { // over there lines may break elsewhere, so the card is measured there
        win.hide();
        win.setBounds({ ...win.getBounds(), x: display.bounds.x, y: display.bounds.y });
      }
      const news = { turn: mine, card, look: look(), ...wears(), hint: stays ? null : hint(again) };
      const { named, ...size } = await new Promise((resolve) => { waiting.clear(); waiting.set(mine, resolve); win.webContents.send('news', 'card', news); });
      if (mine !== turn || !win) return;
      if (!size.width) { hide(true); return false; } // without its stylesheet
      if (named && !told) { told = true; onNamed(); }
      const text = inDip(name, display);
      aside = corner && (() => ({ ...placeStrip(corner.corner, size, display.workArea, display.bounds, corner.step?.()), ...size }));
      const spot = corner ? aside()
        : placeCard({ at, size, area: display.bounds, name: text, aims: cursor.aims, note: card.kind === 'note' });
      const place = { x: Math.round(spot.x), y: Math.round(spot.y), ...size };
      drawn = corner ? null : { size, name: text };
      win.setBounds(place);
      const { width, height } = win.getBounds();
      if (width !== size.width || height !== size.height) win.setBounds(place); // on the way to a screen with another scale Windows stretches it
      if (!quiet) win.showInactive();
      if (stays) setTimeout(() => { if (mine === turn) { hide(true); onGone(); } }, stays);
    },
    window: () => win,
    /** `veiled` says something else now. */
    veil() { win?.setContentProtection(veiled()); },
  };
}

module.exports = { createPanel };
