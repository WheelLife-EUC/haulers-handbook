'use strict';
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');

const UI = path.join(__dirname, 'ui');
const page = (name) => pathToFileURL(path.join(UI, name)).href; // Electron's own loadFile trips over a folder with a % in its name
/** Is one of our own files asking? Compared as file names, because the browser and Windows can spell the same folder differently. */
function ours(event) {
  try { return fileURLToPath(event.senderFrame.url).toLowerCase().startsWith(`${UI}${path.sep}`.toLowerCase()); } catch { return false; } // no page, or not a file
}

/** Lets our own pages call the named functions, and nothing else. */
function connect(ipcMain, calls) {
  ipcMain.handle('call', async (event, name, args) => {
    if (!ours(event)) throw new Error('Not one of the helper\'s own pages');
    if (!Object.hasOwn(calls, name)) throw new Error(`There is no function called ${name}`);
    return calls[name](...(Array.isArray(args) ? args : []));
  });
}

/** Keeps a window on our own page: no following links, no new windows, no permissions. */
function lock(contents) {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event) => event.preventDefault());
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.session.setPermissionRequestHandler((_, __, answer) => answer(false));
  contents.session.setPermissionCheckHandler(() => false);
}

/** Opens a page and says if not all of it came: another program, a virus scanner for one, can hold one of its files shut for a moment. The script of the page says at its end that it ran, and a stylesheet that did not come has no rules. The one of a look the page asks for again by itself. */
async function load(win, name) {
  const whole = () => window.ran === true && [...document.querySelectorAll('link:not(#look)')].every(({ sheet }) => { try { return sheet.cssRules.length > 0; } catch { return false; } });
  await win.loadURL(page(name));
  if (!await win.webContents.executeJavaScript(`(${whole})()`)) throw new Error(`Only a part of ${name} came`);
}

module.exports = { connect, load, lock, page, UI };
