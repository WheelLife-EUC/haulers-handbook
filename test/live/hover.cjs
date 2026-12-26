// A check on the real screen, run by hand: npm run check:hover
// It opens its own window in the corner of the second screen (or the main one with -- --main) for some seconds, reads that spot, and prints counts and the names it drew.
// It never moves the mouse and never prints anything else it may have seen. Leave the mouse alone while it runs: moving it hides the panel, as it should.
'use strict';
const { app, BrowserWindow, screen } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createService } = require('../../src/service');
const { createHover } = require('../../src/hover/hover');
const { createPanel } = require('../../src/hover/panel');
const { createWatch } = require('../../src/hover/watch');

const ROOT = path.join(__dirname, '..', '..');
const START = path.join(os.tmpdir(), 'helper-live-');
const remove = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold a file */ } };
// Windows holds Electron's own files until this program has ended, so each run removes what the one before had to leave.
for (const name of fs.readdirSync(os.tmpdir())) if (name.startsWith(path.basename(START))) remove(path.join(os.tmpdir(), name));
const temp = fs.mkdtempSync(START);
for (const part of ['cache', 'details']) fs.cpSync(path.join(ROOT, 'data', part), path.join(temp, part), { recursive: true });
app.setPath('userData', path.join(temp, 'electron'));
const NAMES = ['Agricium', 'P4-AR Rifle', 'Omnisky III Cannon', 'Recycled Material Composite', 'Medical Supplies', 'Stims'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const service = createService({ dir: temp });
  const display = process.argv.includes('--main') ? screen.getPrimaryDisplay() : screen.getAllDisplays().find((d) => d.id !== screen.getPrimaryDisplay().id) ?? screen.getPrimaryDisplay();
  const area = display.workArea;
  console.log(`screen ${display.size.width}x${display.size.height} at ${display.scaleFactor * 100}%`);
  // In the corner, and larger than the part of the screen that is read, so that other programs' text stays out of it.
  const tall = display.bounds.height;
  const box = { x: area.x, y: area.y, width: Math.min(area.width, Math.round(tall * 0.62) + 220), height: Math.min(area.height, Math.round(tall * 0.4) + 330) };
  const page = `<body style="margin:0;background:#0d1620;color:#cfe3ee;font:18px 'Segoe UI'"><table style="width:100%;border-spacing:24px 30px">${NAMES.map((n, i) => `<tr><td class="n">${n}</td><td>${(i + 3) * 1200}</td><td>${i + 1} SCU</td></tr>`).join('')}</table></body>`;
  const win = new BrowserWindow({ ...box, show: false, frame: false, focusable: false, alwaysOnTop: true, skipTaskbar: true, backgroundColor: '#0d1620' });
  await win.loadURL(`data:text/html,${encodeURIComponent(page)}`);
  win.showInactive();
  const spots = await win.webContents.executeJavaScript('[...document.querySelectorAll(".n")].map((n) => { const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })');
  const panel = createPanel({ preload: path.join(ROOT, 'src', 'preload.js') });
  let answer = null;
  const watch = createWatch({ service, panel, again: (ms) => hover.again(ms) });
  const looks = []; // how long each further look took
  const hover = createHover({
    auto: false, onMoved: watch.moved, onStatus: (s) => { if (s.message) console.log('reader says:', s.state, s.message); },
    onRead: async (r) => { const t = Date.now(); if (r.why === 'again') looks.push(r.ms); await watch.read(r); if (r.why === 'key') answer?.({ lines: r.lines, ms: r.ms, panelMs: Date.now() - t }); },
  });
  hover.start();
  while (hover.status().state !== 'watching') await wait(100);
  await wait(300);
  const read = (at) => new Promise((r) => { answer = r; hover.scanNow(screen.dipToScreenPoint(at)); });

  let right = 0;
  let leaked = 0;
  let badPlace = 0;
  for (let i = 0; i < NAMES.length; i++) {
    const at = { x: Math.round(box.x + spots[i].x), y: Math.round(box.y + spots[i].y) };
    const first = await read(at);
    const got = watch.last().name;
    if (got === NAMES[i]) right++;
    const b = panel.window()?.getBounds();
    const shown = panel.window()?.isVisible();
    const over = b && at.x >= b.x && at.x < b.x + b.width && at.y >= b.y && at.y < b.y + b.height;
    if (!shown || over) badPlace++;
    await wait(150);
    const second = await read(at); // with the panel up: its own text must not be in the picture
    if (second.lines.some((l) => /best place|sell reports|Crafting material|blueprint exists/i.test(l.text))) leaked++;
    console.log(`${NAMES[i]}: read as ${got === NAMES[i] ? 'the same' : got ?? 'nothing'}, ${first.lines.length} lines, ${first.ms} ms to read, ${first.panelMs} ms to the panel, second look ${second.lines.length} lines and ${second.ms} ms`);
    watch.moved();
  }
  console.log(`${right} of ${NAMES.length} right, panel hidden or over the mouse ${badPlace} times, panel read by its own reader ${leaked} times`);

  // The key brought this up, so it stays its 12 seconds whatever becomes of the text, and then goes by itself.
  await read({ x: Math.round(box.x + spots[0].x), y: Math.round(box.y + spots[0].y) });
  const up = Date.now();
  looks.length = 0;
  await wait(3500);
  const stayed = !!panel.window()?.isVisible();
  console.log(`text still there after 3.5 seconds: panel ${stayed ? 'still up' : 'GONE'}, ${looks.length} further looks of ${Math.round(looks.reduce((a, b) => a + b, 0) / (looks.length || 1))} ms`);
  await win.webContents.executeJavaScript('document.body.replaceChildren()');
  while (panel.window()?.isVisible() && Date.now() - up < 16000) await wait(50);
  console.log(`text gone: panel ${panel.window()?.isVisible() ? 'STILL UP after 16 seconds' : `gone ${((Date.now() - up) / 1000).toFixed(1)} seconds after the key`}`);
  console.log(`took the focus: ${BrowserWindow.getFocusedWindow() ? 'yes' : 'no'}`);
  hover.stop();
  win.destroy();
  await wait(300);
  app.quit();
});
app.on('quit', () => remove(temp));
setTimeout(() => { console.log('gave up after 60 seconds'); app.exit(1); }, 60000);
