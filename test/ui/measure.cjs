'use strict';
// A hidden window with the new pages in it, the calls of the service behind it, its picture, and letters that are too pale for the ground they stand on. For shot.cjs (one picture) and electron/pages.cjs (all pages).
// What stands in for the main process, for single calls of the service and for the photos of the wiki:
//   --panel={"state":"stopped"}      laid over hoverStatus()                   --site=uex    this site did not answer at the last try
//   --before=[["setCrime",[2]],…]    calls of the service that are made first  --read=<file.json>    a list of what the screen shows, one for each press of "Read my screen now"
//   --more={"openFolder":true}       the answer of a call by its name: "throw:words" throws, "pick:words" throws only when it is asked to pick, "file:path" is a picture with its bytes
//   --answers=<file.cjs[@which]>     module.exports = (api, which) => ({ call: (...args) => answer })
//   --photos=lost                    photos of the wiki do not come; without it one of our own paintings stands in for each. Nothing is ever fetched
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const argued = (name) => process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const PHOTO = path.join(__dirname, '../../src/ui/art/wide/hangar.avif');
/** A folder of its own for the window, taken away at the end. Has to be called before the app is ready. */
function home() {
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true'; const dir = require('./room.cjs')(); app.setPath('userData', dir);
  app.commandLine.appendSwitch('enable-features', 'NetworkServiceInProcess2'); // one process less for each window: on a busy PC that one did not always come up in time, and then no page loaded
  app.on('quit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows still holds it: the next picture takes it away */ } }); return dir;
}
/** live: with the service behind it. broke gets what the page throws, says what else it tells the console. */
function hidden({ width, height, live = false, broke = [], says = () => {} }) {
  const win = new BrowserWindow({ width, height, useContentSize: true, show: false, frame: false, resizable: true, backgroundColor: '#021e2a', webPreferences: { backgroundThrottling: false, sandbox: true, contextIsolation: true, ...(live && { preload: path.join(__dirname, '../../src/preload.js') }) } });
  resize(win, width, height); offline(win.webContents.session);
  win.webContents.on('console-message', (e) => { if (e.level === 'error') broke.push(`error: ${e.message.slice(0, 200)}`); if ((e.level === 'error' || e.level === 'warning') && !e.message.includes('Electron Security Warning')) says(`${e.level}: ${e.message} (${path.basename(e.sourceId ?? '')}:${e.lineNumber})`); });
  return win;
}
/** Nothing leaves this PC: a page that asks for a photo of the wiki gets one of ours. */
function offline(session) { for (const kind of ['http', 'https']) if (!session.protocol.isProtocolHandled(kind)) session.protocol.handle(kind, () => (argued('photos') === 'lost' ? Response.error() : new Response(fs.readFileSync(PHOTO), { headers: { 'content-type': 'image/avif' } }))); }
/** True to size even where the screen is smaller. */
function resize(win, width, height) { win.setBounds({ x: 0, y: 0, width, height }); win.setContentSize(width, height); }

const ALL = { window: true, hover: true, scan: true, page: true, step: true, back: true, strip: true, move: true, swap: true };
const status = () => { const over = JSON.parse(argued('panel') || '{}'); return { state: 'watching', message: '', on: true, last: null, seen: [], ...over, keys: { ...ALL, ...over.keys } }; };
const PLAIN = { hoverStatus: status, restartHover: status, pickKeys: () => null, showLook: () => null, openLink: () => true, background: () => null, copy: () => null, showPanel: () => null, openFolder: () => null, sizes: () => [1, 1.25, 1.5].map((size) => ({ size, off: null })) };
const answer = (v) => (asked) => { const t = String(v); if (t.startsWith('throw:')) throw new Error(t.slice(6)); if (t.startsWith('pick:')) { if (asked?.pick) throw new Error(t.slice(5)); return null; } if (t.startsWith('file:')) return { name: path.basename(t), bytes: fs.readFileSync(t.slice(5)) }; return v; };
const NEWS = ['data', 'progress', 'book', 'game', 'ticked', 'settings', 'followed', 'history'];
/** The service of stage.cjs behind the window: what the page asks, and the news it hears. What the app itself would answer stands in PLAIN. */
async function serve(win, service) {
  const { api } = service; const calls = { ...PLAIN, letters: (percent) => { if (percent) api.setSettings({ letters: percent / 100 }); return api.settings().letters || win.webContents.getZoomFactor(); }, card: service.card, ...api };
  for (const [name, args = []] of JSON.parse(argued('before') || '[]')) await api[name](...args);
  if (argued('site')) calls.sources = () => api.sources().map((s) => (s.host === argued('site') ? { ...s, error: 'The site does not answer.' } : s));
  if (argued('read')) { const list = JSON.parse(fs.readFileSync(argued('read'), 'utf8')).map((x) => ({ page: 'reputation', ranks: [], jobs: [], money: null, crime: null, unsure: [], ...x })); calls.readPage = calls.byKey = () => service.takePage(list.shift()); }
  for (const [name, v] of Object.entries(JSON.parse(argued('more') || '{}'))) calls[name] = answer(v);
  if (argued('answers')) { const [file, which] = argued('answers').split('@'); Object.assign(calls, require(path.resolve(file))(api, which)); }
  ipcMain.handle('call', (_, name, args) => { if (!Object.hasOwn(calls, name)) throw new Error(`There is no function called ${name}`); return calls[name](...(args ?? [])); });
  for (const event of NEWS) service.on(event, (data) => { if (!win.isDestroyed()) win.webContents.send('news', event, data); });
}
const run = (win, js) => win.webContents.executeJavaScript(js, true);
/** Letters and pictures are there. */
const settled = (win, rest = 300) => run(win, `document.fonts.ready.then(() => Promise.all([...document.images].map((i) => Promise.race([i.decode().catch(() => 0), new Promise((done) => setTimeout(done, 1500))])))).then(() => new Promise((done) => setTimeout(done, ${rest})))`);

/** Of one color only: it was asked for before it was painted. */
const blank = (taken) => { const b = taken.toBitmap(); const step = 4 * Math.max(1, Math.floor(b.length / 20000)); for (let i = step; i + 3 < b.length; i += step) if (b[i] !== b[0] || b[i + 1] !== b[1] || b[i + 2] !== b[2]) return false; return true; };
const once = async (win) => { let last = null; for (let i = 0; i < 6; i++) { try { const taken = await win.webContents.capturePage(); if (!taken.isEmpty()) { last = taken; if (!blank(taken)) return taken; } } catch { /* the window was not painted yet */ } await wait(500); } return last; };
/** A hidden window is painted only when it is asked: the first picture can still show the page of before. */
async function shoot(win) { await once(win); await wait(100); return once(win); }

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
/** Texts that are too pale. The colors behind each are read off a second picture without letters, so pictures behind them count too. */
async function pale(win, letters = 1) {
  await run(win, 'window.check?.blank(true)'); await wait(100); const bare = await shoot(win); await run(win, 'window.check?.blank(false)');
  const texts = await run(win, '(window.check?.texts() ?? []).map(({ el, ...t }) => t)'); if (!bare) return [];
  const bits = bare.toBitmap(); const { width, height } = bare.getSize(); const real = Math.round(Math.sqrt(bits.length / 4 / (width * height))); // how many points of the picture one of its units has
  const k = (real * width) / win.getContentSize()[0] * letters; const W = width * real; const out = [];
  for (const t of texts) {
    if (!/[\p{L}\p{N}]/u.test(t.text)) continue; const [r, g, b] = t.color.match(/[\d.]+/g).map(Number); const own = lum(r, g, b); const all = [];
    for (let y = Math.max(0, Math.floor(t.y * k)); y < (t.y + t.h) * k; y += 2) for (let x = Math.max(0, Math.floor(t.x * k)); x < Math.min(W, (t.x + t.w) * k); x += 2) { const o = (y * W + x) * 4; if (o + 2 < bits.length) all.push(lum(bits[o + 2], bits[o + 1], bits[o])); }
    if (!all.length) continue; all.sort((a, c) => a - c); const back = own > 0.2 ? all[Math.floor(all.length * 0.95)] : all[Math.floor(all.length * 0.05)];
    const ratio = (Math.max(own, back) + 0.05) / (Math.min(own, back) + 0.05); if (ratio < (t.size >= 24 || (t.size >= 18.66 && t.weight >= 700) ? 3 : 4.5)) out.push(`too pale, ${ratio.toFixed(1)} : 1: "${t.text.slice(0, 50)}"`);
  }
  return out;
}
module.exports = { home, hidden, resize, serve, run, settled, shoot, pale, wait };
