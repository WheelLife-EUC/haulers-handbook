'use strict';
const fs = require('node:fs');
const path = require('node:path');

const BUSY = ['EBUSY', 'EPERM', 'EACCES']; // another program has the file open, most often the virus scanner, and only for a moment
function patiently(work) {
  for (let left = 5; ; left--) {
    try { return work(); } catch (err) { if (!left || !BUSY.includes(err.code)) throw err; }
    const until = Date.now() + 40;
    while (Date.now() < until);
  }
}
/** What stands in a file, or null if there is none. */
const readFile = (file) => patiently(() => { try { return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (err) { if (err.code === 'ENOENT') return null; throw err; } });
/** Puts a text in a file in one go: when the power goes, the old one or the new one is there, never half of one. */
function saveFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, text, { flush: true });
  patiently(() => fs.renameSync(`${file}.tmp`, file));
}

/** Why a file can't be written, in one sentence for the player. */
const whyNot = (err, file) => (err.code === 'ENOSPC' ? 'The disk is full.' : BUSY.includes(err.code) ? `The file ${path.basename(file)} is write-protected, or open in another program.` : "The folder of the helper can't be written to.");

/** Saved copies of each source, one JSON file per name. */
function createStore(dir, now = Date.now) {
  try { fs.mkdirSync(dir, { recursive: true }); } catch {
    fs.renameSync(dir, `${dir}-${Date.now()}`); // a file of that name is in the way
    fs.mkdirSync(dir);
  }
  const file = (name) => path.join(dir, `${name}.json`);
  return {
    read(name) {
      try {
        const got = JSON.parse(readFile(file(name)));
        return Number.isFinite(got?.savedAt) && got.data !== undefined ? got : null;
      } catch {
        return null;
      }
    },
    /** Saved names that start with this. */
    names: (start = '') => fs.readdirSync(dir).filter((f) => f.startsWith(start) && f.endsWith('.json')).map((f) => f.slice(0, -5)),
    write(name, data, tag) {
      const tmp = `${file(name)}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ savedAt: now(), tag, data }));
      patiently(() => fs.renameSync(tmp, file(name))); // a crash mid-write leaves the old copy intact
    },
  };
}

module.exports = { createStore, readFile, saveFile, patiently, whyNot, BUSY };
