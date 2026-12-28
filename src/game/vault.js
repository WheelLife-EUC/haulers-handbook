'use strict';
const fs = require('node:fs');
const { readFile, saveFile, patiently } = require('../data/store');

const PLAIN = /^[\x20-\x7e]+$/; const LONGEST = 128; // what the game takes as a passphrase
/** What was pasted, without what stands around it. Null if that can be no passphrase. */
function cleaned(text, longest = LONGEST) {
  const inside = typeof text === 'string' ? text.trim() : '';
  return inside.length <= longest && PLAIN.test(inside) ? inside : null;
}

/** What is said when something goes wrong. The key for UEX has words of its own. */
const PASSPHRASE = {
  wrong: 'This can\'t be the passphrase: click "Game Telemetry Passphrase" in the game\'s options to copy it, then paste it here.',
  unsaved: 'The passphrase for the game could not be saved, so it counts until the helper closes.', unopened: 'The saved passphrase for the game could not be opened.',
  stuck: (file) => `The passphrase is forgotten for now, but its file could not be deleted, so it would be back after the next start. Close the program that has it open, then try again: ${file}`,
};

/**
 * Keeps the passphrase of the game, sealed by Windows for the account of the player. `lock` does the sealing. Without one, or when Windows refuses, it counts
 * until the helper closes, and `kept` is false. What goes wrong is said in fixed words: an error of the lock could have the passphrase in it.
 */
function createVault({ file, lock = null, words = PASSPHRASE, longest = LONGEST }) {
  let key = null;
  let kept = true;
  let turn = 0; // whoever types or forgets one while Windows is still at work has the last word

  /** Says whether it is on the disk now. */
  async function save(text, mine) {
    try {
      if (!await lock?.ready()) return false;
      const sealed = await lock.seal(text);
      if (mine !== turn) return false;
      saveFile(file, sealed.toString('base64'));
      return true;
    } catch { console.error(words.unsaved); return false; }
  }

  /** Says whether the file is gone. */
  function remove(f) {
    try { fs.chmodSync(f, 0o666); } catch { /* there is none */ } // a write-protected one can't be deleted
    try { patiently(() => fs.rmSync(f, { force: true })); return true; } catch { return false; }
  }

  return {
    get: () => key,
    /** Is there one? Whoever only needs to know that doesn't get to see it. */
    get has() { return key !== null; },
    get kept() { return key === null || kept; },
    /** One that can't be opened, because it is damaged or from another account, stays where it is: it may still be of use there. */
    async load() {
      const mine = turn;
      try {
        const sealed = readFile(file);
        if (!sealed || !await lock?.ready()) return;
        const { text, stale } = await lock.open(Buffer.from(sealed, 'base64'));
        if (mine !== turn) return;
        key = cleaned(text, longest);
        kept = true;
        if (key && stale) await save(key, mine);
      } catch { console.error(words.unopened); }
    },
    async set(text) {
      const next = cleaned(text, longest);
      if (!next) throw new Error(words.wrong);
      const mine = ++turn;
      [key, kept] = [next, true];
      const saved = await save(next, mine);
      if (mine === turn) kept = saved;
    },
    async forget() {
      turn++;
      key = null;
      if ([file, `${file}.tmp`].map(remove).includes(false)) throw new Error(words.stuck(file));
    },
  };
}

module.exports = { createVault };
