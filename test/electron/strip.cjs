// Puts the guide's step in every corner of every screen and looks whether it keeps out of the player's way. By hand:
//   npx electron test/electron/strip.cjs        --pictures=<folder> also saves what it drew, --steps=<file> tries the steps of another content file
// Other scales of Windows:   --force-device-scale-factor=1.25
// It all happens in hidden windows and without a sound, but for about a second: focus and mouse can only be checked on a window that is there.
// At the end a second program runs the helper itself, hidden too, to see that the step follows the game.
'use strict';
const { app, BrowserWindow, dialog, globalShortcut, screen } = require('electron');
const programs = require('node:child_process');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { PassThrough } = require('node:stream');
const { createStrip, roomFor } = require('../../src/strip');
const { createPanel } = require('../../src/hover/panel');

const PRELOAD = path.join(__dirname, '..', '..', 'src', 'preload.js');
const told = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const CONTENT = told('steps') ?? path.join(__dirname, '..', '..', 'src', 'data', 'coach', 'path.json');
const OUT = told('pictures');
const APP = told('app'); // the folder of the second program, in which the helper itself runs
const KEYS = { doneKey: 'Control+Alt+N', hideKey: 'Control+Alt+G' };
const CORNERS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'];
const SMALLEST = 15; // letters
const LEAST = 13; // and nothing on the card is written smaller than this
const GAME = { game: true, at: null }; // what the reader says is in front: the game
const OTHER = { game: false, at: null }; // or another program
/** The work area of a screen with 1920 x 1080 pixels at 100%, 125% and 150%. */
const ROOMS = [[1920, 1032], [1536, 816], [1280, 672]];
const START = path.join(os.tmpdir(), 'helper-strip-');
const remove = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold a file */ } };
// Windows holds Electron's own files until this program has ended, so each run removes what the one before had to leave.
if (!APP) for (const name of fs.readdirSync(os.tmpdir())) if (name.startsWith(path.basename(START))) remove(path.join(os.tmpdir(), name));
const temp = APP ?? fs.mkdtempSync(START);
const started = Date.now();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms) { for (const end = Date.now() + ms; Date.now() < end; await wait(20)) { const got = await fn(); if (got) return got; } return null; }

const words = (letters) => 'Walk to the lift, pick the floor with the trains and wait until the doors have opened. '.repeat(4).slice(0, letters - 1).trim().concat('.');
const SHORT = { id: 'short', n: 1, of: 1, title: 'Get up', how: ['Hold Y.'], keys: [{ keys: 'Hold Y', action: 'Get up' }] };
const USUAL = {
  id: 'usual', n: 4, of: 43, title: 'Call your ship to a hangar', how: ['Look at a ship terminal and press F.', 'Pick your ship.', 'Click Retrieve.', 'Read the hangar number next to it.', 'Take the lift to that hangar.', 'Walk to your ship.'],
  keys: [{ keys: 'F', action: 'Use it' }, { keys: 'Left Shift', action: 'Run' }], way: null, ways: { Lorville: 'The terminals are to the left.' },
};
const NEXT = { id: 'next', n: 5, of: 43, title: 'Take off', how: ['Hold R to start the ship.', 'Ask for the doors to open.'], way: 'The doors are in the roof.', ways: { Lorville: 'The doors are in the roof.' } };
const LONG = { id: 'long', n: 128, of: 143, title: words(110), how: Array.from({ length: 9 }, () => words(280)) }; // the content files allow 280 letters
/** The steps that players really get, once they are there, each with the longest way that somebody can have. */
function real() {
  let steps = [];
  try { steps = JSON.parse(fs.readFileSync(CONTENT, 'utf8')).stages.flatMap((s) => s.steps); } catch { /* not there yet */ }
  return steps.map((s, i) => ({ ...s, n: i + 1, of: steps.length, way: Object.values(s.where ?? {}).sort((x, y) => y.length - x.length)[0] ?? null }));
}

const results = [];
const check = (name, ok, seen = '') => { results.push({ name, ok: !!ok }); fs.writeSync(1, `${ok ? 'ok    ' : 'WRONG '} ${name}${ok ? '' : `: ${typeof seen === 'string' ? seen : JSON.stringify(seen)}`}\n`); };
let windows = null; // the program that asks Windows about a window
let second = null; // and the one with the helper in it
function finish(code) {
  windows?.kill();
  second?.kill();
  remove(temp);
  app.exit(code);
}

app.setPath('userData', path.join(temp, 'electron'));
app.on('window-all-closed', () => {});

// Nothing here counts as a click, so the page stays as untouched as it is in the game.
const ask = (win, code) => win.webContents.executeJavaScript(code);
const LOOK = `(async () => {
  const moving = document.getAnimations().map((a) => a.effect.getTiming().duration);
  const strip = document.querySelector('#strip');
  for (let i = 0; i < 100 && (innerWidth < strip.offsetWidth || innerHeight < strip.offsetHeight); i++) await new Promise((r) => setTimeout(r, 10)); // the window's new size takes a moment to get here
  for (const a of document.getAnimations()) a.finish();
  const page = document.documentElement;
  const all = (what) => [...document.querySelectorAll(what)];
  const size = (e) => parseFloat(getComputedStyle(e).fontSize);
  const { right, bottom } = strip.getBoundingClientRect();
  const corner = parseFloat(getComputedStyle(strip.firstChild).borderBottomRightRadius); // this much is cut off there
  const cut = all('h1, p, li, div:not(.card), section b, kbd').filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight || right - b.right + bottom - b.bottom < corner; });
  return {
    moving, scrolls: page.scrollWidth > innerWidth || page.scrollHeight > innerHeight, cut: cut.length, letters: size(strip), least: Math.min(...all('#strip *').map(size)), text: page.innerText.replace(/\\s+/g, ' ').trim(),
    actions: all('.do li').length, keys: all('section kbd').map((e) => e.textContent), ours: all('.ours').map((e) => [...e.childNodes].map((x) => x.textContent).join(' ')),
    own: [...document.fonts].map((f) => f.status).join(), // the letters that its stylesheet asks for
  };
})()`;
/** Writes down everything the page wants to say, and what became of it. */
const LISTEN = `window.heard = []; { const speak = speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak = (u) => { const one = { text: u.text, volume: u.volume, rate: u.rate, lang: u.lang, local: u.voice?.localService ?? null, clicked: navigator.userActivation.hasBeenActive, focus: document.hasFocus() }; heard.push(one); for (const e of ['start', 'end', 'error']) u.addEventListener(e, (ev) => { one[e] = ev.error ?? true; }); speak(u); }; } true`;
const heard = (win) => ask(win, 'heard');

async function picture(win, name) {
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  const take = () => until(() => win.webContents.capturePage().then((img) => (img.isEmpty() ? null : img)).catch(() => null), 1500);
  await take(); // it still shows the moment before
  const shot = await take();
  if (shot) fs.writeFileSync(path.join(OUT, `${name}.png`), shot.toPNG());
}

async function hidden() {
  const strip = createStrip({ preload: PRELOAD, quiet: true });
  const main = screen.getPrimaryDisplay();
  const { height: tall } = main.workArea;
  /** A third of the height. With the smallest letters it may be half, and wider. A scaled screen may round it up. */
  function tooLarge({ width, height }, see, area = main.workArea) {
    const room = roomFor(area);
    const small = see.letters <= SMALLEST * room.scale;
    return width > (small ? room.wide : room.width) + 2 || height > (small ? room.most : room.height) + 2;
  }

  { // a loop with a better one beside it: four keys at the bottom
    await strip.show({ ...SHORT, id: 'loop', how: ["This loop brings about 116,000 aUEC an hour now, it was 204,000 when you began. Better: Rat's Nest, Starlight Service, Orbituary, about 255,000 aUEC an hour, reported 5 days ago.", 'Buy 38 SCU of Diamond at 5,484 aUEC per SCU, 208,392 in all, reported today.'] }, { ...KEYS, backKey: 'Control+Alt+B', moveKey: 'Control+Alt+M', swapKey: 'Control+Alt+L' });
    const win = strip.window(); const see = await ask(win, LOOK);
    check('a better loop has its key on the card, all four keys fit, and the one for moving makes room', !see.scrolls && !see.cut && see.ours.join() === 'Ctrl Alt N Done,Ctrl Alt L Change loop,Ctrl Alt B Step back,Ctrl Alt G Hide' && !tooLarge(win.getBounds(), see), see);
    await picture(win, 'loop');
  }
  for (const step of [SHORT, USUAL, LONG]) {
    await strip.show(step, { ...KEYS });
    const win = strip.window();
    const { width, height } = win.getBounds();
    const see = await ask(win, LOOK);
    const more = step.how.length - see.actions;
    check(`the ${step.id} step fits without a scroll bar, nothing is cut off, and nothing is too small to read`, !see.scrolls && !see.cut && see.least >= LEAST * roomFor(main.workArea).scale, see);
    check(`the ${step.id} step takes ${width} x ${height} with letters of ${see.letters}, and leaves the game in view`, !tooLarge({ width, height }, see), { width, height });
    check(`the ${step.id} step shows ${see.actions} of its ${step.how.length} actions${more ? ' and says how many are missing' : ''}`, see.actions >= 1 && (more ? step === LONG && see.text.includes(`and ${more} more in the window`) : !/more in the window/.test(see.text)), see.text);
    check(`the ${step.id} step says where you are and which keys to press`, see.text.includes(`STEP ${step.n} of ${step.of}`) && see.ours.join() === 'Ctrl Alt N Done,Ctrl Alt G Hide', see);
    check(`the ${step.id} step moves in once, for less than half a second`, see.moving.length > 0 && see.moving.every((ms) => ms < 500), see.moving);
    if (step === USUAL) check('keys are drawn as keys, also those that no action names, and it says that the way depends on the place', see.keys.join() === 'F,Left Shift' && /PLACE Pick your place in the window/.test(see.text), see);
    if (step === USUAL) check('it has the letters that come with Windows and look like those of the game', see.own === 'loaded', see.own);
    await picture(win, step.id);
  }

  const wrong = [];
  for (const display of screen.getAllDisplays()) for (const corner of CORNERS) {
    await strip.show(USUAL, { ...KEYS, corner, display: display.id });
    const b = strip.window().getBounds();
    const a = display.workArea;
    const gap = { left: b.x - a.x, right: a.x + a.width - b.x - b.width, top: b.y - a.y, bottom: a.y + a.height - b.y - b.height };
    const [end, side] = corner.split('-');
    const { y, height } = display.bounds;
    const under = (y + height - b.y - b.height) / height; // at the bottom left the game has signs of its own, up to a sixth of the height
    if (Object.values(gap).some((g) => g < 16) || gap[side] > 32 || (corner === 'bottom-left' ? under < 0.17 || under > 0.19 : gap[end] > 32)) wrong.push({ corner, display: display.id, gap, under });
  }
  check(`it stands in the right corner on ${screen.getAllDisplays().length} screens`, !wrong.length, wrong);
  await strip.show(USUAL, { ...KEYS, display: 12345 });
  check('a screen that is not there means the main one', screen.getDisplayMatching(strip.window().getBounds()).id === main.id);

  const win = strip.window();
  await strip.show(NEXT, { ...KEYS });
  await ask(win, LOOK);
  await ask(win, 'window.mark = document.querySelector("h1"); true');
  await strip.show({ ...NEXT }, { ...KEYS });
  check('the same step again leaves everything as it is', await ask(win, 'mark.isConnected'));
  await strip.show(NEXT, { ...KEYS, corner: 'top-left', doneKey: '' });
  const other = await ask(win, LOOK);
  check('the same step in another corner does not move in again', !other.moving.length, other.moving);
  check('a key that does not work is not shown', /Tick it off in the window/.test(other.text) && other.ours.join() === 'Ctrl Alt G Hide', other);
  check('a key in an action is drawn as one, also when the step does not list it', other.keys.join() === 'R', other.keys);
  check('the way from where the player is stands below the actions', /doors to open\. PLACE The doors are in the roof\./.test(other.text), other.text);
  const apart = []; // from the edge at which it stands
  for (const corner of ['top-left', 'bottom-left']) {
    await strip.show(NEXT, { ...KEYS, corner });
    const { x, y, width, height } = win.getBounds();
    win.setBounds({ x, y, width, height: height + 60 });
    apart.push(await until(() => ask(win, `innerHeight > ${height + 50} && [document.querySelector('#strip').getBoundingClientRect()].map((b) => ${corner === 'top-left' ? 'b.top' : 'innerHeight - b.bottom'}).join()`), 1500));
  }
  check('while the window has not got its new size yet, the card already stands at the edge that stays', apart.join() === '0,0', apart);
  win.webContents.debugger.attach();
  await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await strip.show(USUAL, { ...KEYS });
  const calm = await ask(win, LOOK);
  check('with reduced motion nothing moves', !calm.moving.length, calm.moving);
  win.webContents.debugger.detach();

  const steps = real();
  if (!steps.length) check('the steps of the guide are not there yet, so only made-up ones were tried', true);
  for (const [w, h] of [[main.workArea.width, tall], ...ROOMS]) {
    const [bad, letters] = [[], []];
    let [tallest, missing] = [0, 0];
    const workArea = { x: main.workArea.x, y: main.workArea.y, width: w, height: h };
    screen.getPrimaryDisplay = () => ({ ...main, workArea });
    for (const s of steps) {
      await strip.show(s, { ...KEYS });
      const see = await ask(win, LOOK);
      const { width, height } = win.getBounds();
      tallest = Math.max(tallest, height);
      letters.push(see.letters);
      missing += s.how.length - see.actions;
      if (see.scrolls || see.cut || see.least < LEAST || tooLarge({ width, height }, see, workArea) || see.actions < 4) bad.push({ id: s.id, width, height, ...see });
      if (h === 672) await picture(win, `small-${s.id}`); else if (h === tall) await picture(win, s.id);
    }
    if (steps.length) check(`all ${steps.length} steps of the guide fit on a screen of ${w} x ${h}: up to ${tallest} high, letters of ${Math.min(...letters)} to ${Math.max(...letters)}, ${missing} actions left out`, !bad.length && (h === 672 || !missing), bad);
  }
  delete screen.getPrimaryDisplay;
}

/** The keys are pressed while the game has the keyboard, so the page has no focus and was never clicked. */
async function aloud() {
  const strip = createStrip({ preload: PRELOAD, quiet: true });
  await strip.show(SHORT, { ...KEYS });
  const win = strip.window();
  await ask(win, LISTEN);
  await strip.show(NEXT, { ...KEYS });
  check('it says nothing unless asked to', !(await heard(win)).length);
  await strip.show(NEXT, { ...KEYS, speak: true });
  const first = await until(async () => { const h = await heard(win); return h[0]?.start && h; }, 5000) ?? await heard(win);
  check('it reads the title, the actions and the way aloud when asked, without focus and without a click', first.length === 1 && first[0].start && !first[0].error && !first[0].clicked && !first[0].focus && first[0].text === 'Take off. Hold R to start the ship. Ask for the doors to open. The doors are in the roof.', first);
  check('with an English voice of this computer, at normal speed, and silent in this check', first[0]?.local === true && /^en/i.test(first[0].lang) && first[0].rate === 1 && first[0].volume === 0, first);
  await strip.show(NEXT, { ...KEYS, speak: true });
  check('the same step is not read twice', (await heard(win)).length === 1);
  await strip.show(USUAL, { ...KEYS, speak: true });
  const second = await until(async () => { const h = await heard(win); return h[1]?.start && h; }, 5000) ?? await heard(win);
  check('the next step stops the one before', second[0].error === 'interrupted' && second[1]?.start && !second[1].error, second);
  // The main window can read a step too. A second strip plays its part here.
  const other = createStrip({ preload: PRELOAD, quiet: true });
  await other.show(SHORT, { ...KEYS });
  other.hide();
  await wait(150);
  check('another window that has nothing to read does not stop it', (await heard(win)).length === 2 && !(await heard(win))[1].error, await heard(win));
  await other.show(SHORT, { ...KEYS, speak: true });
  const third = await until(async () => { const h = await heard(win); return h[1]?.error && h; }, 2000);
  check('but a new text there stops the old one here', third, await heard(win));
  await ask(other.window(), LISTEN);
  await other.show(NEXT, { ...KEYS, speak: true });
  await until(async () => (await heard(other.window()))[0]?.start, 5000);
  other.hide();
  const last = await until(async () => { const h = await heard(other.window()); return h[0]?.error && h; }, 2000);
  check('hiding it stops the reading', last && !(await ask(other.window(), 'speechSynthesis.speaking')), await heard(other.window()));
}

/** The player goes to another program and comes back. The voice stays in the game. */
async function away() {
  const strip = createStrip({ preload: PRELOAD, quiet: true });
  await strip.show(SHORT, { ...KEYS });
  const win = strip.window();
  await ask(win, LISTEN);
  /** Waits until the last of so many texts has come that far. */
  const said = (count, what, ms = 6000) => until(async () => { const h = await heard(win); return h.length === count && h.at(-1)[what] && h; }, ms);
  await strip.show(NEXT, { ...KEYS, speak: true });
  await said(1, 'start');
  strip.game(OTHER);
  check('the voice stops when the player goes to another program', (await said(1, 'error', 1500))?.[0].error === 'interrupted', await heard(win));
  strip.game(GAME);
  const again = await said(2, 'start');
  check('and reads the step once more when the game is back, because it was cut off', again?.[1].text === again?.[0].text, await heard(win));
  strip.game(OTHER);
  await said(2, 'error', 1500);
  await strip.show(SHORT, { ...KEYS, speak: true });
  await wait(300);
  const silent = (await heard(win)).length === 2;
  strip.game(GAME);
  const whole = await said(3, 'end');
  check('a step that comes while the player is away is read when the game is back', silent && whole?.[2].text === 'Get up. Hold Y.', await heard(win));
  strip.game(OTHER);
  await wait(400);
  strip.game(GAME);
  await wait(300);
  check('and not again after the next time, because it was read to its end', (await heard(win)).length === 3, await heard(win));
}

async function farewell() {
  const strip = createStrip({ preload: PRELOAD, quiet: true });
  await strip.show(null, { ...KEYS });
  check('somebody who finished long ago is left alone', !strip.window());
  await strip.show(USUAL, { ...KEYS });
  const win = strip.window();
  strip.game(OTHER);
  await strip.show(null, { ...KEYS });
  const see = await ask(win, LOOK);
  check('after the last step comes one friendly line', /last step/.test(see.text) && see.text.length < 80 && !see.scrolls && !see.cut, see);
  await picture(win, 'finished');
  await wait(1200);
  let gone = 0;
  win.hide = () => { gone++; };
  strip.game(GAME);
  const back = Date.now();
  await wait(7000);
  check('it can be read in peace once the game is back', !gone);
  check('and goes away by itself', await until(() => gone === 1, 3000), `${Date.now() - back} ms`);
}

/** What only Windows knows about a window: who gets the mouse there, whether pictures of the screen leave it out, and which one lies above. */
const FACTS = `$ProgressPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Facts {
  [StructLayout(LayoutKind.Sequential)] struct R { public int L, T, Right, B; }
  [StructLayout(LayoutKind.Sequential)] struct P { public int X, Y; }
  delegate bool Each(IntPtr h, IntPtr x);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(P p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint what);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetWindowDisplayAffinity(IntPtr h, out uint a);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr x);
  public static string Say(long id) {
    var h = new IntPtr(id); R r; uint a; int depth = 0; GetWindowRect(h, out r); GetWindowDisplayAffinity(h, out a);
    EnumWindows((w, x) => { if (w == h) return false; depth++; return true; }, IntPtr.Zero);
    bool mouse = GetAncestor(WindowFromPoint(new P { X = (r.L + r.Right) / 2, Y = (r.T + r.B) / 2 }), 2) == h;
    return "{\\"mouse\\":" + (mouse ? 1 : 0) + ",\\"front\\":" + (GetForegroundWindow() == h ? 1 : 0) + ",\\"unseen\\":" + (a == 17 ? 1 : 0) + ",\\"depth\\":" + depth + "}";
  }
}
'@
[Console]::Out.WriteLine('ready')
while ($null -ne ($line = [Console]::In.ReadLine())) { [Console]::Out.WriteLine([Facts]::Say([long]$line)) }`;
function askWindows() {
  windows = programs.spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(FACTS, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = readline.createInterface({ input: windows.stdout })[Symbol.asyncIterator]();
  const ready = lines.next();
  return async (win) => { await ready; windows.stdin.write(`${win.getNativeWindowHandle().readBigUInt64LE()}\n`); return JSON.parse((await lines.next()).value); };
}

/** For a moment the strip is really there, on the second screen if there is one. */
async function visible(facts) {
  const panel = createPanel({ preload: PRELOAD, quiet: true });
  await panel.open(); // the hover panel was there first
  await facts(panel.window());
  const strip = createStrip({ preload: PRELOAD, volume: 0 });
  let focused = 0;
  app.on('browser-window-focus', (event) => { if (event) focused++; });
  const main = screen.getPrimaryDisplay();
  const display = (screen.getAllDisplays().find((d) => d.id !== main.id) ?? main).id;
  const ours = new BrowserWindow({ x: main.workArea.x + 40, y: main.workArea.y + main.workArea.height - 300, width: 300, height: 200, show: false }); // plays our own window, which has the focus elsewhere
  const at = Date.now();
  const coming = strip.show(SHORT, { ...KEYS, display, speak: true });
  const win = strip.window();
  app.emit('browser-window-focus', null, ours);
  const early = win.isVisible();
  await coming;
  check('it comes up, but not before there is something in it', !early && win.isVisible(), { early });
  const seen = await facts(win);
  check('it never has the focus', !focused && !seen.front && !win.isFocused() && !BrowserWindow.getFocusedWindow(), { focused, ...seen });
  check('a click goes to whatever lies under it', !seen.mouse, seen);
  check('pictures of the screen leave it out', seen.unseen, seen);
  ours.setBounds(win.getBounds());
  const under = await until(() => !win.isVisible(), 1000);
  app.emit('browser-window-blur', null, ours);
  check('it makes room when our own window moves to that spot, and comes back when the player leaves it', under && win.isVisible(), { under });
  await strip.show(NEXT, { ...KEYS, display, speak: true });
  check('the next step takes its place without taking the focus', win.isVisible() && !focused && !(await facts(win)).front, { focused });
  // A game can put itself on top of everything at any time. Here a hidden window plays the game.
  const game = new BrowserWindow({ width: 300, height: 200, show: false, skipTaskbar: true });
  game.setAlwaysOnTop(true, 'screen-saver');
  const order = async () => [panel.window(), win, game].reduce(async (list, w) => [...await list, (await facts(w)).depth], []);
  const [, stripUnder, gameOver] = await order();
  await strip.show(USUAL, { ...KEYS, display });
  const [top, middle, low] = await order();
  check('the next step comes back above a game that has put itself on top, and stays under the hover panel', gameOver < stripUnder && top < middle && middle < low, { stripUnder, gameOver, top, middle, low });
  strip.game(OTHER);
  const still = win.isVisible();
  const left = await until(() => !win.isVisible(), 1000);
  await strip.show(NEXT, { ...KEYS, display });
  check('a moment after another program has come to the front it is gone, and the next step does not bring it up there', still && left && !win.isVisible(), { still, left });
  game.setAlwaysOnTop(true, 'screen-saver');
  strip.game(GAME);
  const here = win.isVisible();
  const [high, between, below] = await order();
  check('with the game it is back at once, above it and without the focus', here && high < between && between < below && !focused && !(await facts(win)).front, { here, high, between, below, focused });
  game.destroy();
  strip.hide();
  check('it hides again', !win.isVisible());
  app.emit('browser-window-blur', null, ours);
  check('and stays hidden when our own window loses the focus', !win.isVisible());
  ours.destroy();
  const out = (f) => !f.mouse && !f.front && f.unseen;
  await strip.show(USUAL, { ...KEYS, display });
  const again = await facts(win);
  check('shown again it still keeps out of the way', win.isVisible() && out(again), again);
  win.close();
  const back = await until(() => strip.window() !== win && strip.window()?.isVisible() && strip.window(), 3000);
  const fresh = back && await facts(back);
  check('closed by another program it comes back by itself, and keeps out of the way', back && out(fresh) && !focused, { fresh, focused });
  // The other way round, so that these questions could have been answered with no.
  back.setIgnoreMouseEvents(false);
  back.setContentProtection(false);
  const open = await facts(back);
  strip.hide();
  check('the questions about mouse and pictures can tell the difference', open.mouse && !open.unseen, open);
  fs.writeSync(1, `it was on the screen for ${Date.now() - at} ms\n`);
}

/** The helper itself, in a second program. That one tells what it saw, and then it is closed in the middle of a text. */
async function inTheHelper() {
  const env = { ...process.env, HELPER_DATA: path.join(temp, 'app') };
  delete env.HELPER_QUIET;
  second = programs.spawn(process.execPath, [...process.argv.slice(1).filter((a) => !a.startsWith('--pictures=')), `--app=${env.HELPER_DATA}`], { env, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  let [at, last] = [0, {}];
  readline.createInterface({ input: second.stdout }).on('line', (line) => {
    if (line.startsWith('{')) [at, last] = [Date.now(), JSON.parse(line)];
    else if (line) { results.push({ ok: line.startsWith('ok') }); fs.writeSync(1, `${line}\n`); }
  });
  const [took] = await Promise.all([new Promise((r) => { second.on('exit', () => r(at ? Date.now() - at : null)); }), new Promise((r) => { second.on('close', r); })]);
  check(`closing it while the voice of Windows reads ends the program, after ${took} ms`, took !== null && took < 2000, took); // the voice alone would hold it for 5 to 20 seconds
  const saved = (name) => { try { return JSON.parse(fs.readFileSync(path.join(env.HELPER_DATA, name), 'utf8')); } catch (err) { return { err: err.message }; } };
  const { bounds, budget } = saved('settings.json');
  check('and nothing is lost: the last setting, the last step and the place of the window', budget === last.budget && JSON.stringify(bounds) === JSON.stringify(last.bounds) && saved('book.json').coach?.done.includes(last.step), { last, bounds, budget });
}
/** What happens in there. Nothing gets on the screen, no key is taken, nobody is asked for data, and the reader says what this check wants. */
async function helper() {
  const [there, places, keys, reader, drawn] = [new Set(), [], {}, new PassThrough(), new Set()];
  const screenOf = (win) => screen.getDisplayMatching(win.getBounds()).id;
  process.env.HELPER_DATA = APP; // also when this part is started alone: the player's own folder is none of its business
  // This player had the step on last time. There is one item, without which no page but Settings is drawn.
  fs.mkdirSync(path.join(APP, 'cache'), { recursive: true });
  fs.writeFileSync(path.join(APP, 'cache', 'uexCommodities.json'), JSON.stringify({ savedAt: Date.now(), tag: null, data: [{ id: 1, name: 'Agricium', code: 'AGRI', kind: 'Metal' }] }));
  fs.writeFileSync(path.join(APP, 'settings.json'), JSON.stringify({ strip: true }));
  fs.writeFileSync(path.join(APP, 'book.json'), JSON.stringify({ coach: { asked: true, level: 'flying' } }));
  const { prototype } = BrowserWindow;
  prototype.show = prototype.showInactive = function () { there.add(this); places.push([this, screenOf(this), drawn.has(this)]); };
  app.on('browser-window-created', (_, win) => win.once('ready-to-show', () => drawn.add(win)));
  prototype.hide = function () { there.delete(this); };
  prototype.isVisible = function () { return there.has(this); };
  prototype.focus = prototype.maximize = prototype.restore = () => {};
  dialog.showErrorBox = (title, text) => { throw new Error(`${title}: ${text}`); };
  globalShortcut.register = (combo, press) => { keys[combo] = press; return true; };
  globalThis.fetch = async () => { throw new TypeError('Nobody is asked in this check'); };
  programs.spawn = () => Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: reader, stderr: new PassThrough() });
  require('../../src/main');
  await app.whenReady();
  app.emit('second-instance'); // an impatient player has started it twice

  const titled = (title) => until(() => BrowserWindow.getAllWindows().find((w) => w.getTitle().replace(/:.*/, '') === title), 8000); // behind the colon stands the page that is open
  const main = await titled('Hauler\'s Handbook');
  await until(() => !main.webContents.isLoading(), 8000);
  const call = (name, ...args) => ask(main, `helper.call(${[name, ...args].map((x) => JSON.stringify(x)).join(', ')})`);
  const front = (d) => reader.write(`${JSON.stringify({ type: 'front', game: !!d, ...(d && screen.dipToScreenPoint({ x: d.bounds.x + Math.round(d.bounds.width / 2), y: d.bounds.y + Math.round(d.bounds.height / 2) })) })}\n`);
  const one = screen.getPrimaryDisplay();
  const two = screen.getAllDisplays().find((d) => d.id !== one.id) ?? one;

  const strip = await titled('Hauler\'s Handbook step');
  await until(() => there.has(strip), 5000);
  const came = places.map(([win]) => win.getTitle());
  check('at the start the step comes after the window, which may cover its corner', places.length > 1 && places[0][0] === main, came);
  check('and the window not before its first picture, or Windows would never say that it is ready', places[0][2], came);

  // The pages of Settings: what they say without a step, and whether they notice the keys
  const open = (to) => ask(main, `import('./frame/nav.mjs').then((m) => { m.go(${JSON.stringify(to)}); })`);
  const page = () => ask(main, 'document.querySelector(".under > main")?.innerText.replace(/\\s+/g, " ") ?? ""');
  await call('coachSet', { asked: false });
  await until(() => ask(main, '!!document.querySelector("nav .entry")'), 8000);
  await open(['settings', { tab: 'step' }]);
  const ticked = (label) => ask(main, `[...document.querySelectorAll('main [role="switch"]')].find((t) => (t.getAttribute('aria-label') ?? t.innerText).trim().startsWith(${JSON.stringify(label)}))?.getAttribute('aria-checked')`);
  await until(async () => /There is no step yet/.test(await page()), 5000);
  const before = await page();
  check('with nothing answered yet Settings says why no step comes', /There is no step yet/.test(before), before);
  const follows = [];
  const AGAIN = 700; // pressed again any sooner, a key counts as held down
  for (const [key, name, label, tab] of [['G', 'strip', 'Show it over the game', 'step'], ['J', 'hover', 'Show the panel by itself', 'panel']]) {
    await open(['settings', { tab }]);
    await until(() => ticked(label), 2000);
    for (let i = 0; i < 2; i++) {
      keys[`Control+Alt+${key}`]();
      const now = String((await call('settings'))[name]);
      follows.push(await until(async () => await ticked(label) === now, 500));
      await wait(AGAIN);
    }
  }
  check('its ticks follow the keys', follows.every(Boolean), follows);

  // The keys where the step can't be seen
  const panel = await titled('Hauler\'s Handbook panel');
  const answer = async (press, text) => { await wait(AGAIN); keys[`Control+Alt+${press}`](); return await until(async () => there.has(panel) && (await ask(panel, 'document.body.innerText')).includes(text), 1500) ?? ask(panel, 'document.body.innerText'); };
  await call('coachSet', { asked: true, level: 'flying' });
  await until(() => there.has(strip), 2000);

  // The page Guide me: its button knows whether the step is shown, on the card of the next step too
  const named = (name) => `[...document.querySelectorAll("main button")].find((b) => b.innerText.trim() === ${JSON.stringify(name)})`;
  const press = (name) => ask(main, `${named(name)}?.click()`);
  const button = (text) => until(() => ask(main, `${named(text)}?.ariaPressed === ${JSON.stringify(String(text.startsWith('Shown')))}`), 1500);
  await call('coachSet', { home: 'Area 18' }); // the question where they are takes the place of that button on the page
  await open(['guide', {}]);
  await until(() => ask(main, `!!${named("Done, what's next?")}`), 8000);
  const says = [await button('Shown over the game')];
  await press('Shown over the game');
  says.push(await button('Show it over the game'));
  const { step: { title: was } } = await call('coach');
  await press("Done, what's next?");
  says.push(await until(() => ask(main, `!document.querySelector("main h1").textContent.includes(${JSON.stringify(was)})`), 1500), await button('Show it over the game'));
  await press('Show it over the game');
  says.push(await button('Shown over the game'), (await call('settings')).strip);
  check('the button on the page knows whether the step is shown over the game, on every card', says.every(Boolean), says);
  front(null);
  await until(() => !there.has(strip), 2000);
  const off = await answer('G', 'The step no longer comes up in the game');
  const on = await answer('G', 'The step comes up in the game');
  check('in another program the key for the step says what it did, both ways', off === true && on === true, { off, on });
  await wait(200);
  const { step } = await call('coach');
  const done = await answer('N', `Done: ${step.title}`);
  check('in the helper the step waits while another program is in front, and the key answers at the mouse', !there.has(strip) && done === true, { there: there.has(strip), done });
  main.setBounds(one.workArea);
  app.emit('browser-window-focus', {}, main);
  await wait(1300); // a key that is pressed again sooner counts as held down
  const next = (await call('coach')).step;
  const covered = await answer('N', `Done: ${next.title}`);
  check('so it does while our own window lies over the corner', !there.has(strip) && covered === true, { there: there.has(strip), covered });
  app.emit('browser-window-blur', {}, main);
  places.length = 0;
  front(two);
  await until(() => there.has(strip), 2000);
  const { x, y, height } = strip.getBounds();
  const whole = two.bounds;
  check('it comes up on the screen the game is on and on no other, at the bottom left unless the player wants it elsewhere', there.has(strip) && places.every(([w, id]) => w !== strip || id === two.id) && x - whole.x < 40 && Math.abs(y + height - whole.y - whole.height * 0.82) < 3, { x, y, height, whole });
  front(one);
  check('follows the game to another screen', await until(() => there.has(strip) && screenOf(strip) === one.id, 2000), strip.getBounds());
  front(null);
  check('and goes with it', await until(() => !there.has(strip), 1000));

  await ask(main, `import('./lib/speak.mjs').then(({ speak }) => { speak(${JSON.stringify(words(280))}, { volume: 0 }); return true; })`);
  await until(() => ask(main, 'speechSynthesis.speaking'), 5000);
  await wait(4500); // in its first seconds the voice does not hold the program yet
  const last = { step: (await call('coach')).step.id, budget: 4321 };
  await call('coachStep', last.step, 'done');
  await call('setSettings', { budget: last.budget });
  main.setBounds({ x: one.workArea.x + 60, y: one.workArea.y + 50, width: 1001, height: 701 });
  fs.writeSync(1, `${JSON.stringify({ ...last, bounds: main.getNormalBounds() })}\n`);
  main.close();
}

app.whenReady().then(async () => {
  if (APP) return helper();
  const facts = askWindows();
  const goodbye = farewell();
  await Promise.all([hidden(), away()]);
  await aloud();
  await visible(facts);
  await inTheHelper(); // not at the same time: Windows lets only one voice speak, so the others would have to wait
  await goodbye;
  const failed = results.filter((r) => !r.ok).length;
  fs.writeSync(1, `${results.length - failed} of ${results.length} right, in ${((Date.now() - started) / 1000).toFixed(1)} s\n`);
  finish(failed ? 1 : 0);
});
// Without these two, Electron shows a box on the screen and waits for a click.
for (const event of ['uncaughtException', 'unhandledRejection']) process.on(event, (err) => { fs.writeSync(1, `THE CHECK ITSELF FAILED: ${err?.stack ?? err}\n`); finish(1); });
setTimeout(() => { fs.writeSync(1, 'gave up after 60 seconds\n'); finish(1); }, 60000);
