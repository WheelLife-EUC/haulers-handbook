'use strict';
// The player's own picture behind the pages of the window. The helper keeps one small copy of it in the data folder, under a new name each time, because the pages know a picture by its name.
const fs = require('node:fs/promises');
const path = require('node:path');

const WIDE = 2560; // no window shows more of it
const MOST = 200e6; // bytes: a file larger than that is no photo
const MINE = /^backdrop_[0-9a-z]+_[\w-]+\.jpg$/;
const UNREADABLE = 'This file can\'t be read as a picture.';

/** "Meine Flotte (2).png" stands in the name of the copy, so that the player knows it again. */
const plain = (file) => path.parse(file).name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'picture';
const nameOf = (file) => file.replace(/^backdrop_[0-9a-z]+_|\.\w+$/g, '').replaceAll('-', ' ');

/**
 * dir: the data folder. choose() asks for a file and gives its path, or null. read(path) makes a picture of it: { isEmpty(), getSize(), resize(), toJPEG() }, as nativeImage does. get() and set(name) are the setting.
 * sure: false says that the settings were damaged, so nobody knows which picture was wanted: this time none is cleared away.
 * The answer is a function: ({}) the picture there is, ({ pick: true }) another one, ({ remove: true }) none, ({ undo: true }) the one that was removed last. It gives { name, bytes }, or null where there is none.
 */
function createBackdrop({ dir, choose, read, get, set, sure = true, now = Date.now }) {
  const at = (file) => path.join(dir, file);
  const drop = (file) => (MINE.test(file ?? '') ? fs.rm(at(file), { force: true }).catch(() => {}) : null); // nothing else in this folder is ours to delete
  let removed = null; // stays until another one is picked, so that it can come back
  /** What the settings say, and those that were deleted and can be put back within a week. It throws when one of them can't be read: another program may hold it. */
  const gone = (none) => (err) => { if (err.code !== 'ENOENT') throw err; return none; };
  async function wanted() { const old = (await fs.readdir(at('deleted')).catch(gone([]))).filter((f) => /^settings-\d+\.json$/.test(f)).map((f) => path.join('deleted', f)); return (await Promise.all(['settings.json', ...old].map((f) => fs.readFile(at(f), 'utf8').catch(gone(''))))).join('\n'); }
  if (sure) Promise.all([fs.readdir(dir), wanted()]).then(([files, named]) => Promise.all(files.filter((f) => f !== get() && !named.includes(f)).map(drop)), () => {}); // what was removed before the last end goes. While nobody can say what is still wanted, everything stays
  async function there(file = get()) {
    if (!file) return null;
    try { return { name: nameOf(file), bytes: await fs.readFile(at(file)) }; } catch { return null; } // somebody took it out of the folder
  }
  async function take(from) {
    const { size } = await fs.stat(from).catch(() => ({ size: Infinity })); const image = size <= MOST ? read(from) : null;
    if (!image || image.isEmpty()) throw new Error(UNREADABLE);
    const bytes = (image.getSize().width > WIDE ? image.resize({ width: WIDE, quality: 'best' }) : image).toJPEG(88); if (!bytes.length) throw new Error(UNREADABLE);
    const file = `backdrop_${now().toString(36)}_${plain(from)}.jpg`; await fs.writeFile(at(file), bytes); return file;
  }
  return async function backdrop({ pick = false, remove = false, undo = false } = {}) {
    if (pick) {
      const from = await choose(); if (!from) return null;
      const file = await take(from); const before = get(); set(file); await drop(before); await drop(removed); removed = null;
    } else if (remove) { if (!get()) return null; removed = get(); set(''); return null; } else if (undo && removed) { set(removed); removed = null; }
    return there();
  };
}

module.exports = { createBackdrop };
