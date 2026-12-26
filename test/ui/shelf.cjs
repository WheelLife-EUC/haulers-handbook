'use strict';
// The lists of the sample are read and put together once in each process, however many services play on them: that is most of the time and of the memory a service takes, and a file of tests makes a new one after everything that was written.
// Whoever wants that loads this before src/service.js, which takes these functions when it is loaded itself. What comes out is the same to the last word: the functions below only make something out of what they are given.
//   SHELF=off    everything anew each time, as in the program itself        SHELF=hard    what is shared is frozen, so that whoever changes it is found out
const fs = require('node:fs');
const path = require('node:path');

const HOW = process.env.SHELF ?? 'on'; const MOST = 4; // so many different states of the lists are kept for each function
const plain = (v) => v !== null && typeof v === 'object' && [Object.prototype, Array.prototype].includes(Object.getPrototypeOf(v));
/** The same thing, or a table of the same things, two levels deep. */
function same(a, b, deep = 2) {
  if (Object.is(a, b)) return true; if (!deep || !plain(a) || !plain(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a); return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k], deep - 1));
}
const all = []; const keep = (v) => { if (HOW === 'hard') all.push(v); return v; };
const hard = new Set();
/** Freezes what is shared so far. Called when a service stands: while it is made its lists are still being put together. */
function harden(list = all.splice(0)) {
  for (const v of list) {
    if (v === null || typeof v !== 'object' || hard.has(v)) continue; hard.add(v);
    if (v instanceof Map || v instanceof Set) { harden([...v].flat()); continue; }
    harden(Object.values(v)); Object.freeze(v);
  }
}
const once = (fn) => { const known = []; return (...args) => { const old = known.find((k) => same(k.args, args, 3)); if (old) return old.gives; const gives = keep(fn(...args)); known.unshift({ args, gives }); known.length = Math.min(known.length, MOST); return gives; }; };

if (HOW !== 'off') {
  const at = (name) => require(path.join(__dirname, '../../src/data', name)); const files = new Map();
  const store = at('store'); const { createStore } = store;
  /** A file is known by its name, its time and its length: a second name of the sample's file is the same one, a copy of it too (Windows gives a file only 1,023 names), and what somebody writes is a new one. */
  store.createStore = (dir, ...more) => {
    const own = createStore(dir, ...more);
    return { ...own, read(name) { let key; try { const s = fs.statSync(path.join(dir, `${name}.json`), { bigint: true }); key = [name, s.mtimeNs, s.size].join(); } catch { return own.read(name); } if (!files.has(key)) files.set(key, keep(own.read(name))); return files.get(key); } };
  };
  const sources = at('sources'); const { fit } = sources; const fitted = new WeakMap(); // what a list keeps of its file
  sources.fit = (source, data) => { if (data === null || typeof data !== 'object') return fit(source, data); if (!fitted.has(data)) fitted.set(data, new Map()); const of = fitted.get(data); if (!of.has(source)) of.set(source, keep(fit(source, data))); return of.get(source); };
  for (const [file, name] of [['update', 'applyUpdate'], ['catalog', 'buildCatalog'], ['deposits', 'buildAreas'], ['mining', 'buildOres'], ['rep', 'buildTracks'], ['blueprints', 'buildUses'], ['wikelo', 'wikeloTrades'], ['places', 'buildPlaces'], ['places', 'mapOnly'], ['spell', 'createSpell']]) if (at(file)[name]) at(file)[name] = once(at(file)[name]);
}
module.exports = { harden };
