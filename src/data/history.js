'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { readFile, BUSY } = require('./store');

const YEAR = 365 * 86400;
const ENOUGH = 3; // reports that make an average
const PRICE = { sell: 2, buy: 3 }; // where a mark has what the shop pays, and what it asks
/**
 * The price lists whose old prices are kept, each in a file of its own. The price site gives only the newest report of each shop. For 1 aUEC of raw ore
 * somebody filled in a blank, and of gear only the few hundred shops that buy it are kept, not the thousands that sell it.
 */
const LISTS = {
  cargo: { source: 'uexCommodityPrices', thing: 'id_commodity', counts: (r) => r.price_sell > 0 || r.price_buy > 0 },
  ore: { source: 'uexRawPrices', thing: 'id_commodity', counts: (r) => r.price_sell > 1 },
  gear: { source: 'uexItemPrices', thing: 'id_item', counts: (r) => r.price_sell > 0 },
};
const EMPTY = () => ({ since: null, checked: null, same: 0, moved: 0, version: [], shops: {} });

/**
 * Lays a price list over the store. A mark is [first report, last report, what the shop pays, what it asks], times in seconds: this price stood from the one report
 * to the other. Every row has the date of its own report, so it does not matter how often a list is fetched. `version` keeps when each version of the game came.
 */
function add(store, kind, rows, { now, version = null }) {
  const was = store ?? EMPTY();
  const { thing, counts } = LISTS[kind];
  const sec = Math.floor(now / 1000);
  let shops = was.shops; // it stays the same one as long as nothing is new
  const put = (key, marks) => { if (shops === was.shops) shops = { ...shops }; shops[key] = marks; };
  let [same, moved, other] = [0, 0, 0];
  for (const r of rows ?? []) {
    const at = r.date_modified || r.date_added;
    if (!at || !counts(r)) continue;
    const [key, sell, buy] = [`${r.id_terminal}|${r[thing]}`, r.price_sell || 0, kind === 'ore' ? 0 : r.price_buy || 0];
    const marks = shops[key];
    const last = marks?.at(-1);
    if (!last) { put(key, [[at, at, sell, buy]]); other++; continue; }
    if (at <= last[1]) continue;
    if (last[2] === sell && last[3] === buy) { put(key, [...marks.slice(0, -1), [last[0], at, sell, buy]]); same++; } else { put(key, [...marks, [at, at, sell, buy]]); moved++; }
  }
  const old = sec - YEAR;
  for (const key in shops) { const marks = shops[key]; if (marks.length > 1 && marks[0][1] < old) { put(key, marks.filter((m, i) => m[1] >= old || i === marks.length - 1)); other++; } }
  const isNew = !!version && was.version.at(-1)?.[1] !== version;
  return {
    store: { since: was.since ?? sec, checked: sec, same: was.same + same, moved: was.moved + moved, version: isNew ? [...was.version, [sec, version]] : was.version, shops },
    changed: isNew || same + moved + other > 0,
  };
}

const lists = new WeakMap(); // the shops of a store never change, the next list makes a new one
const shopsOf = ({ shops }) => { if (!lists.has(shops)) lists.set(shops, Object.keys(shops).map((key) => ({ key, marks: shops[key] }))); return lists.get(shops); };

/** The marks that say something about the time from this second on. A price stands until the next report, so the last one from before belongs to it. */
const stood = (marks, from) => marks.filter((m, i) => from == null || m[1] >= from || !(marks[i + 1]?.[0] <= from));

/** The line of one side: [first report, last report, price]. A mark that is there because the other price changed is no step in it. */
function pricesOf(marks, side) {
  const line = [];
  for (const m of marks) {
    const price = m[PRICE[side]];
    if (!(price > 0)) continue;
    if (line.at(-1)?.[2] === price) line.at(-1)[1] = m[1]; else line.push([m[0], m[1], price]);
  }
  return line;
}

/** What a shop paid on average, once there are enough reports. Of a price that stood for a while only its first and its last report are known. Those from before `from` don't count. */
function average(marks, { side = 'sell', from = null } = {}) {
  const own = marks.filter((m) => m[PRICE[side]] > 0 && (from == null || m[1] >= from)).map((m) => [m[PRICE[side]], m[0] === m[1] || m[0] < from ? 1 : 2]);
  const reports = own.reduce((n, [, times]) => n + times, 0);
  return { usual: reports >= ENOUGH ? Math.round(own.reduce((sum, [price, times]) => sum + price * times, 0) / reports) : null, reports };
}

/** Every shop whose price is another one than at this second, once, with both prices. What it pays comes before what it asks. A price that is back where it was did not move. */
function movedSince(store, since) {
  const out = [];
  for (const { key, marks } of shopsOf(store)) {
    if (marks.length < 2 || marks.at(-1)[0] <= since) continue;
    const last = marks.at(-1);
    const then = marks.findLast((m) => m[0] <= since) ?? marks[0];
    const side = Object.keys(PRICE).find((s) => then[PRICE[s]] > 0 && last[PRICE[s]] > 0 && then[PRICE[s]] !== last[PRICE[s]]);
    if (side) out.push({ key, side, before: then[PRICE[side]], after: last[PRICE[side]], at: last[0] });
  }
  return out;
}

/** How many shops that were known at this second somebody has reported again since. */
const againSince = (store, since) => shopsOf(store).filter(({ marks }) => marks[0][0] <= since && marks.at(-1)[1] > since).length;

/** Of the prices that `isLike` this one, given the shop and the price: how many the next report named, and in how many of those it was lower, or higher. */
function whatCame(store, isLike, side = 'sell') {
  const [n, got] = [PRICE[side], { of: 0, lower: 0, higher: 0 }];
  for (const { key, marks } of shopsOf(store)) {
    marks.forEach((m, i) => {
      const next = m[1] > m[0] ? m[n] : marks[i + 1]?.[n]; // it stood for a while, so the report after the first one named it again
      if (!(next > 0) || !(m[n] > 0) || !isLike(key, m[n])) return;
      got.of += 1;
      if (next < m[n]) got.lower += 1; else if (next > m[n]) got.higher += 1;
    });
  }
  return got;
}

/** What stands in a saved file, or null if that is no store. A mark that makes no sense is left out. */
function understand(text) {
  let saved = null;
  try { saved = JSON.parse(text); } catch { /* damaged */ }
  const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isMap(saved) || !isMap(saved.shops)) return null;
  const isMark = (m) => Array.isArray(m) && m.length > 3 && m.every(Number.isFinite);
  const number = (v, none) => (Number.isFinite(v) ? v : none);
  const shops = Object.fromEntries(Object.entries(saved.shops).map(([key, marks]) => [key, Array.isArray(marks) ? marks.filter(isMark) : []]).filter(([, marks]) => marks.length));
  const version = Array.isArray(saved.version) ? saved.version.filter((v) => Number.isFinite(v?.[0]) && typeof v[1] === 'string') : [];
  return { since: number(saved.since, null), checked: number(saved.checked, null), same: number(saved.same, 0), moved: number(saved.moved, 0), version, shops };
}

/** As patiently() of store.js, but nobody waits meanwhile. */
async function patient(work) {
  for (let left = 5; ; left--) {
    try { return await work(); } catch (err) { if (!left || !BUSY.includes(err.code)) throw err; }
    await pause(40);
  }
}

/**
 * The stores in their folder. Whoever asks only reads: what is new is written down by save(), later and beside everything else, because a disk that is busy with the game
 * takes seconds. A file that can't be read is kept beside the new one, and `lost` says so. When somebody deletes the files, the marks are gone as well.
 * Without a folder they last until the helper closes.
 */
function createHistory({ dir, now = Date.now }) {
  const stores = new Map();
  const saved = new Set(); // lists that have a file
  const unsaved = new Set(); // lists with something that is not in their file yet
  const damaged = new Set(); // lists whose file makes no sense
  let [writing, lost] = [Promise.resolve(), false];
  const file = (kind) => path.join(dir, `${kind}.json`);
  const isGone = (kind) => saved.has(kind) && !fs.existsSync(file(kind));

  /** The store of one list. Null while another program keeps the file shut: a new one would be written over it. */
  function get(kind) {
    if (isGone(kind)) for (const known of [stores, saved, unsaved]) known.delete(kind);
    if (stores.has(kind)) return stores.get(kind);
    let store = EMPTY();
    if (dir) {
      try {
        const text = readFile(file(kind));
        const got = text === null ? store : understand(text);
        if (!got) { damaged.add(kind); lost = true; } else { store = got; if (text !== null) saved.add(kind); }
      } catch (err) { console.error(`The old prices could not be opened: ${err.message}`); return null; }
    }
    stores.set(kind, store);
    return store;
  }

  /** Takes in the lists as they were fetched. Says whether they brought something new. */
  function take(raw, { version = null } = {}) {
    let isNew = false;
    for (const [kind, { source }] of Object.entries(LISTS)) {
      const rows = raw?.[source];
      const store = rows?.length ? get(kind) : null;
      if (!store) continue;
      const got = add(store, kind, rows, { now: now(), version });
      stores.set(kind, got.store);
      if (got.changed) { unsaved.add(kind); isNew = true; }
    }
    return isNew;
  }

  async function write(kind) {
    const [store, to, tmp] = [get(kind), file(kind), `${file(kind)}.tmp`];
    if (!unsaved.delete(kind)) return; // deleted since
    try {
      await fs.promises.mkdir(dir, { recursive: true });
      if (damaged.has(kind)) await patient(() => fs.promises.rename(to, path.join(dir, `${kind}-damaged-${now()}.json`)));
      damaged.delete(kind);
      await fs.promises.writeFile(tmp, JSON.stringify(store), { flush: true }); // a year of marks is nothing that the next list brings again
      if (isGone(kind)) return void await fs.promises.rm(tmp, { force: true });
      await patient(() => fs.promises.rename(tmp, to));
      saved.add(kind);
    } catch (err) { if (!isGone(kind)) { unsaved.add(kind); console.error(`The old prices could not be saved: ${err.message}`); } }
  }
  /** Writes down what is new, one after the other. What went wrong is tried again the next time. */
  const save = () => (writing = writing.then(async () => { if (dir) for (const kind of [...unsaved]) await write(kind); }));

  return { take, get, save, get lost() { return lost; } };
}

module.exports = { LISTS, add, stood, pricesOf, average, movedSince, againSince, whatCame, createHistory };
