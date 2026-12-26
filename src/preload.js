'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const listeners = []; // [event, function]. One ear for all of them, or Electron takes the many parts of a page that listen for a leak
ipcRenderer.on('news', (_, name, data) => { for (const [event, fn] of listeners) if (event === name) fn(data); });

// The only door between the screens and the rest of the app: call a named function, or listen for news.
contextBridge.exposeInMainWorld('helper', {
  call: (name, ...args) => ipcRenderer.invoke('call', String(name), args),
  on: (event, fn) => { listeners.push([event, fn]); },
  panelSize: (turn, width, height, named) => ipcRenderer.send('panel-size', { turn, width, height, named }),
});
