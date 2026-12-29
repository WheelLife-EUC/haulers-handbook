'use strict';
// The prices the player saw at a cargo kiosk, or in a shop for gear, themselves: kept in a file of their own on this PC, laid over what players reported, and made into a report for UEX.
//
// Where a kiosk stood has two sources that never mix:
//   where  { terminalId, by: 'game' | 'you' }  what the game told, or the place the player typed in a short time ago. For their own runs only. It stays on this PC, and no report is ever made from it
//   shop   the terminal the player picked for these prices by hand, or, with `filled`, the one that the names and the goods on the screen left over. Only this goes into a report
// `reads` are the shops whose name stood on the screen. Where they leave a doubt they are offered to the player. `filled` is false once the player has spoken: then nothing on the screen changes it any more.
const { readFile, saveFile } = require('./store');
const { highFirst, lowFirst, usualOf } = require('./catalog');

const HOUR = 3600000;
const KEPT = 7 * 24 * HOUR; // after a week a price has most likely changed
const VISITS = 40;
const ROWS = { cargo: 120, gear: 600 }; // things in one visit. The largest shops have 88 and 552
const AGAIN = 30 * 60000; // so long nothing goes to UEX a second time because only the stock moved: whoever buys there changes it themselves, and UEX turns down a whole report for one repeat in it
const TOGETHER = { known: 30 * 60000, unknown: 2 * 60000 }; // so long after the last look the same kiosk is still the same visit. Where nobody knows the place, whoever comes back may stand at another one. Shops for gear stand door to door, so there each one that is opened counts for itself
const SENDABLE = 12 * HOUR; // an older price is no news to others
const [EMPTY, FULL] = [1, 7];
const SIDES = ['buy', 'sell'];
const MOST = 500; // prices in one report. What is left goes with the next press
/** What was looked at, and how UEX wants it. Of gear it takes neither a stock nor a level. A visit in an old file has no kind: it is cargo. */
const KINDS = {
  cargo: { type: 'commodity', row: (r, id) => ({ id_commodity: id, [`price_${r.side}`]: r.price, [`scu_${r.side}`]: r.scu, [`status_${r.side}`]: r.status }) },
  gear: { type: 'item', row: (r, id) => ({ id_item: id, [`price_${r.side}`]: r.price }) },
};
const kindOf = (v) => (v?.kind === 'gear' ? 'gear' : 'cargo');

/** A time that was seen by the player ends in half a millisecond, those of the lists never do. So it can be told in every age and every oldest of two, however far it has been handed on. */
const stamp = (at) => Math.floor(at) + 0.5;
const isSight = (at) => typeof at === 'number' && at % 1 !== 0;

const isWhole = (n, from, to) => Number.isInteger(n) && n >= from && n <= to;
/** A shop for gear doesn't say how many it has, and a counter for raw ore may not. */
const isRow = (r, kind) => !!r && typeof r.id === 'string' && typeof r.name === 'string' && SIDES.includes(r.side) && isWhole(r.price, 1, 1e9) && (kind === 'gear' ? r.scu === null : (r.scu === null && r.id.startsWith('commodity|')) || isWhole(r.scu, 0, 1e7)) && (r.status === null || isWhole(r.status, EMPTY, FULL)) && Number.isFinite(r.at);
const keyOf = (r) => `${r.side}:${r.id}`;
const numberOr = (x, other = null) => (Number.isInteger(x) ? x : other);
/** What stands in the file, as far as it can be used. */
function fit(got) {
  const visits = (Array.isArray(got?.visits) ? got.visits : []).filter((v) => v && Number.isFinite(v.id) && Number.isFinite(v.last) && Array.isArray(v.rows)).map((v) => ({
    id: v.id, kind: kindOf(v), last: v.last, where: Number.isInteger(v.where?.terminalId) && ['game', 'you'].includes(v.where.by) ? { terminalId: v.where.terminalId, by: v.where.by } : null, shop: numberOr(v.shop), filled: v.filled === true ? true : v.filled === false || numberOr(v.shop) !== null ? false : null,
    reads: (Array.isArray(v.reads) ? v.reads : []).filter(Number.isInteger),
    rows: v.rows.filter((r) => isRow(r, kindOf(v))).map((r) => ({ id: r.id, name: r.name, side: r.side, price: r.price, scu: r.scu, status: r.status, at: r.at, about: r.about === true, off: r.off === true, doubt: r.doubt === true, sent: Number.isFinite(r.sent) ? r.sent : null, maybe: Number.isFinite(r.maybe) ? r.maybe : null })),
  }));
  return { visits };
}

/** Of two looks at one shop: what both say, or everything where they agree on nothing. */
const both = (was, now) => { const same = was.filter((x) => now.includes(x)); return same.length ? same : [...new Set([...was, ...now])]; };

function createSights({ file, now = Date.now }) {
  let all = { visits: [] };
  try { all = fit(JSON.parse(readFile(file) ?? '{}')); } catch { console.error('The prices you saw could not be read, so they start anew.'); }
  const freshest = (v) => v.rows.length && now() - v.last < KEPT;
  /** Writes down what is left after `visits` were changed. */
  function save(visits) {
    all = { visits: visits.map((v) => ({ ...v, rows: v.rows.filter((r) => now() - r.at < KEPT).slice(-ROWS[v.kind]) })).filter(freshest).sort((a, b) => b.last - a.last).slice(0, VISITS) };
    saveFile(file, JSON.stringify(all, null, 1));
  }
  const at = (v) => v.shop ?? v.where?.terminalId ?? null;
  const visit = (id) => all.visits.find((v) => v.id === id) ?? null;
  const change = (id, how) => { if (!visit(id)) return false; save(all.visits.map((v) => (v.id === id ? how(v) : v))); return true; };
  /** Another look at the same shop takes the place of what was seen there before. What was sent already stays with its visit. */
  const settled = (visits, newest) => (at(newest) === null ? visits : visits.map((v) => (v.id === newest.id || at(v) !== at(newest) ? v : { ...v, rows: v.rows.filter((r) => r.sent || !newest.rows.some((n) => keyOf(n) === keyOf(r) && n.at >= r.at && !n.doubt)) })));

  return {
    get: () => all.visits.filter(freshest),
    visit, at,
    /** What two looks at a kiosk, or at a shop for gear, agreed on. `began` is when it was opened. A fact with `doubt` counts for nothing until the player says it is right. → the id of the visit it belongs to. */
    note(facts, { began, where = null, reads = [], kind = 'cargo' }) {
      const time = now();
      const known = (v) => !!where && v.where?.terminalId === where.terminalId && (v.shop === null || v.shop === where.terminalId);
      const same = all.visits.find((v) => v.kind === kind && (v.last >= began || (known(v) && time - v.last < TOGETHER.known) || (kind === 'cargo' && !where && !v.where && v.shop === null && time - v.last < TOGETHER.unknown))) ?? null;
      const v = same ?? { id: all.visits.some((x) => x.id === time) ? time + 1 : time, kind, last: time, where: null, shop: null, filled: null, reads: [], rows: [] };
      const counts = (f) => v.rows.some((o) => keyOf(o) === keyOf(f) && !o.doubt); // a doubtful one doesn't take its place
      const rows = facts.filter((f) => !f.doubt || !counts(f)).map(({ id, name, side, price, scu = null, status = null, about = false, doubt = false }) => ({ id, name, side, price, scu, status, at: time, about, off: false, doubt, sent: null, maybe: null }));
      /** The very same as before, seen again, was sent already. With another stock it is news for the player, but for UEX only after a while. What they unticked stays so. */
      const kept = (r) => {
        const was = v.rows.find((o) => keyOf(o) === keyOf(r));
        if (!was || was.price !== r.price) return r;
        if (was.scu === r.scu && (was.status === r.status || r.status === null)) return { ...was, at: r.at };
        const { sent, maybe, off } = was;
        return time - (sent ?? maybe ?? -Infinity) < AGAIN ? { ...r, sent, maybe, off } : { ...r, off: off && !maybe };
      };
      const next = { ...v, last: time, where: v.where ?? where, reads: both(v.reads, reads), rows: [...v.rows.filter((o) => !rows.some((r) => keyOf(r) === keyOf(o))), ...rows.map(kept)] };
      save(settled([next, ...all.visits.filter((x) => x !== same)], next));
      return next.id;
    },
    /** The player says which shop it was, or takes that back with null. With `filled` it is the screen that says it, or no longer does: that never goes over the word of the player, nor changes what was sent. */
    shop(id, terminalId, { filled = false } = {}) {
      const v = visit(id);
      if (filled && (!v || v.filled === false || v.shop === terminalId || v.rows.some((r) => r.sent || r.maybe))) return false;
      return change(id, (x) => ({ ...x, shop: numberOr(terminalId), filled: filled ? (terminalId === null ? null : true) : false })) && (save(settled(all.visits, visit(id) ?? { shop: null })), true);
    },
    /** The player puts a row right, or ticks it off. One that was put right is another report than the one that was sent. */
    row: (id, key, patch) => change(id, (v) => ({
      ...v, rows: v.rows.map((r) => {
        if (keyOf(r) !== key) return r;
        const next = { ...r, ...Object.fromEntries(['price', 'scu', 'status', 'off'].filter((k) => k in patch).map((k) => [k, patch[k]])) };
        if ('price' in patch) next.about = false;
        if ('price' in patch || patch.sure) next.doubt = false;
        if (next.scu === 0) next.status = EMPTY; else if (next.status === EMPTY) next.status = null;
        if (['price', 'scu', 'status'].some((k) => next[k] !== r[k])) next.sent = next.maybe = null;
        return isRow(next, v.kind) ? next : r;
      }),
    })),
    remove: (id, key = null) => change(id, (v) => ({ ...v, rows: key === null ? [] : v.rows.filter((r) => keyOf(r) !== key) })),
    /** Puts a visit back as it was. */
    restore(v) { const [good] = fit({ visits: [v] }).visits; if (good) save([good, ...all.visits.filter((x) => x.id !== good.id)]); },
    /** These rows went through, or, with `maybe`, nobody knows. */
    sent: (id, keys, { maybe = false } = {}) => change(id, (v) => ({ ...v, rows: v.rows.map((r) => (keys.includes(keyOf(r)) ? { ...r, ...(maybe ? { maybe: now(), off: true } : { sent: now(), maybe: null }) } : r)) })),
    /** The places the game told. The prices stay, but nobody knows any more where they were seen. */
    forgetGame() { if (all.visits.some((v) => v.where?.by === 'game')) save(all.visits.map((v) => (v.where?.by === 'game' ? { ...v, where: null } : v))); },
    clear() { all = { visits: [] }; },
    count: () => all.visits.filter(freshest).reduce((n, v) => n + v.rows.length, 0),
  };
}

// --- For the player's own runs ---
/** UEX tells how much a shop still takes from how much it has and how full it is: a shelf that is 2 of 7 full takes three and a half times what is on it. The kiosk shows only what it has, so the same is done here. */
const demandOf = ({ scu, status }) => (status > EMPTY && scu ? Math.round((scu * FULL) / status) : null);
/** The terminals for cargo that the offers know, with what each trades: id → { terminalId, shop, place, placeId, system, buy: Set, sell: Set }. `raw`: it only buys ore as it comes out of the rock. */
function shopsOf(cargo) {
  const shops = new Map();
  for (const e of cargo) for (const side of SIDES) for (const o of e[side]) {
    if ((o.stockCode == null && !o.raw) || o.terminalId == null) continue;
    if (!shops.has(o.terminalId)) shops.set(o.terminalId, { terminalId: o.terminalId, shop: o.shop, place: o.place, placeId: o.placeId, system: o.system, ...(o.raw && { raw: true }), ...(o.stolen && { stolen: true }), buy: new Set(), sell: new Set() });
    shops.get(o.terminalId)[side].add(e.id);
  }
  return shops;
}
/** The same for the shops that sell gear. */
function countersOf(things) {
  const shops = new Map();
  for (const e of things) for (const side of SIDES) for (const o of e[side]) {
    if (o.terminalId == null || o.stockCode != null) continue;
    if (!shops.has(o.terminalId)) shops.set(o.terminalId, { terminalId: o.terminalId, shop: o.shop, place: o.place, placeId: o.placeId, system: o.system, ...(o.stolen && { stolen: true }), buy: new Set(), sell: new Set() });
    shops.get(o.terminalId)[side].add(e.id);
  }
  return shops;
}
/** The newest sight of each thing in each shop: [{ id, side, terminalId, row }]. */
function newestOf(visits, at) {
  const best = new Map();
  for (const v of visits) { const terminalId = at(v); if (terminalId !== null) for (const row of v.rows) { if (row.doubt) continue; const key = `${terminalId}|${keyOf(row)}`; if (!best.has(key) || best.get(key).row.at < row.at) best.set(key, { id: row.id, side: row.side, terminalId, row }); } }
  return [...best.values()];
}
/**
 * Lays what the player saw over what was reported. A report that is newer stays. `base` remembers what was there before, so that a sight can be taken back: Map of a thing → { buy, sell, usualSell }.
 * `shops` are the terminals for cargo, `counters` the shops for gear.
 * → the things that changed.
 */
function lay(sights, { byId, shops, counters = new Map(), base, now }) {
  const touched = new Set(base.keys());
  for (const [e, was] of base) Object.assign(e, was);
  base.clear();
  const known = (e) => (e?.kind === 'commodity' ? shops : counters);
  const wanted = Map.groupBy(sights.filter((s) => now - s.row.at < KEPT && byId.has(s.id) && known(byId.get(s.id)).has(s.terminalId)), (s) => byId.get(s.id));
  for (const [e, list] of wanted) {
    const next = { buy: e.buy, sell: e.sell };
    for (const { side, terminalId, row } of list) {
      const reported = e[side].find((o) => o.terminalId === terminalId);
      if (reported && (reported.updatedAt ?? 0) >= row.at) continue;
      const { buy, sell, ...shop } = known(e).get(terminalId);
      const { price, scu, status, at } = row;
      const amount = e.kind !== 'commodity' ? { stock: null, demand: null } : side === 'buy' ? { stock: scu, demand: null } : { stock: null, demand: demandOf(row) };
      const offer = { usual: null, boxes: [], source: 'UEX', ...shop, ...reported, price, updatedAt: stamp(at), old: false, ...amount, ...(e.kind === 'commodity' && { stockCode: status ?? (scu === null ? null : scu ? 0 : EMPTY) }), sight: true };
      next[side] = [...next[side].filter((o) => o !== reported && o.terminalId !== terminalId), offer];
    }
    if (next.buy === e.buy && next.sell === e.sell) continue;
    base.set(e, { buy: e.buy, sell: e.sell, usualSell: e.usualSell });
    if (next.buy !== e.buy) e.buy = [...next.buy].sort(lowFirst);
    if (next.sell !== e.sell) { e.sell = [...next.sell].sort(highFirst); e.usualSell = usualOf(e.sell); }
    touched.add(e);
  }
  return touched;
}

/**
 * Which of the shops at one place was it? By the goods: the only one there, or the only one that trades any of them. `reads`, the names on the screen, decide between two.
 * → a terminal, or null where nobody can say.
 */
function shopAmong(there, facts, reads = []) {
  if (!there.length) return null;
  const trades = there.filter((s) => facts.some((f) => s[f.side].has(f.id)));
  if (!trades.length) return null;
  const all = trades.filter((s) => facts.filter((f) => s[f.side].has(f.id)).length * 2 >= facts.length);
  const named = trades.filter((s) => reads.includes(s.terminalId));
  const [one, more] = named.length === 1 ? named : trades.length === 1 ? all : [];
  return one && !more ? one : null;
}

const missing = (v, s) => v.rows.filter((r) => !r.doubt && !s[r.side].has(r.id)).length;
/**
 * The shop that the screen alone gives away, or null. A name only one shop has is enough, if it trades at least half of what was seen. Where several shops have the name, it has to trade all of it, and
 * each of the others has to lack two things: the reports have gaps, and one thing that is only missing there would name the wrong shop up to once in ten times.
 */
function provenBy(v, shops) {
  const rows = v.rows.filter((r) => !r.doubt).length; const named = v.reads.map((id) => shops.get(id)).filter(Boolean);
  if (!rows || !named.length) return null;
  if (named.length === 1) return missing(v, named[0]) * 2 <= rows && missing(v, named[0]) < rows ? named[0].terminalId : null;
  const one = named.find((s) => !missing(v, s));
  return one && named.every((s) => s === one || missing(v, s) >= 2) ? one.terminalId : null;
}

// --- For UEX ---
/** Why a row can't be sent, or null. */
function lacks(row, now, kind = 'cargo') {
  if (row.sent) return 'sent';
  if (row.doubt) return 'doubt';
  if (now - row.at >= SENDABLE) return 'late';
  if (row.about) return 'price';
  if (kind === 'gear') return null; // a shop for gear says neither how many it has nor how full it is
  if (row.scu === null) return 'amount';
  return row.status === null ? 'level' : null;
}
/**
 * The report about one visit, made from the shop the player picked or the screen gave away, and from nothing else that says where they were. Null without that shop or without a row to send.
 * `numberOf` gives the number UEX has for a thing.
 */
function reportOf({ shop, rows, kind }, { numberOf, version, picture = null, now }) {
  const how = KINDS[kindOf({ kind })];
  const going = shop === null ? [] : rows.filter((r) => !r.off && !lacks(r, now, kind) && numberOf(r.id) != null).slice(0, MOST);
  if (!going.length) return null;
  return {
    keys: going.map(keyOf),
    body: {
      id_terminal: shop, type: how.type, is_production: 1,
      prices: going.map((r) => how.row(r, numberOf(r.id))),
      date_added: Math.floor(Math.min(...going.map((r) => r.at)) / 1000), ...(version && { game_version: version }), ...(picture && { screenshot: picture }),
    },
  };
}

module.exports = { createSights, shopsOf, countersOf, newestOf, lay, shopAmong, provenBy, missing, both, lacks, reportOf, keyOf, stamp, isSight, KEPT };
