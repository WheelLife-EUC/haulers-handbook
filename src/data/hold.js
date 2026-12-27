'use strict';
// What lies in the player's ship. No source tells it: the game says how much money goes and comes, the counter shows the price, and the rest is counted here. So an amount only stands when it comes out even, and everything else is a question.
const { autoLoad } = require('./trade');

const EVEN = 0.05; // of one SCU: so far off a whole amount it may come out
const ROUNDED = 0.5; // aUEC for each SCU: the counter shows whole ones, and counts with what is behind them
const NEARLY = 0.1; // a price moves a little between the report and the counter
const SANE = 2; // times more or less than reported: then the price was misread
const DAY = 86400000;
const LINES = 200; // cargo in all ships
const TOP = 1e6; // SCU in one line
const KINDS = ['bought', 'sold', 'gone']; // what is asked
const round = (n) => Math.round(n * 1000) / 1000;
const whole = (n) => Math.round(n);
const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);

// --- The list ---
const keyOf = ({ id, shipId }) => `${shipId ?? ''}|${id}`;
/** More of the same goods in the same ship goes onto the same line. What it cost in all is known only as long as each part of it is. */
function add(list, { id, scu, cost = null, shipId = null, from = null, at, by = 'you' }) {
  if (!(scu > 0)) return list;
  const old = list.find((x) => keyOf(x) === keyOf({ id, shipId }));
  if (!old) return [...list, { id, scu: round(scu), cost: cost === null ? null : whole(cost), shipId, from, at, by }];
  return list.map((x) => (x !== old ? x : { ...x, scu: round(x.scu + scu), cost: x.cost === null || cost === null ? null : whole(x.cost + cost), from: from ?? x.from, at: Math.max(x.at, at), by }));
}
/** Takes so much of it out of this ship, never more than is there, and with it its share of the cost. `took` has what is really gone, so that Undo brings back just that. */
function off(list, { id, scu, shipId = null }) {
  const old = scu > 0 && list.find((x) => keyOf(x) === keyOf({ id, shipId }));
  if (!old) return { list, took: null };
  const gone = round(Math.min(scu, old.scu));
  const left = round(old.scu - gone);
  const cost = old.cost === null ? null : left > 0 ? whole((old.cost * gone) / old.scu) : old.cost;
  return { list: list.flatMap((x) => (x !== old ? [x] : left > 0 ? [{ ...x, scu: left, cost: cost === null ? null : x.cost - cost }] : [])), took: { ...old, scu: gone, cost } };
}

// --- The price at the counter ---
const PER = /[/|]\s*[S5][CG][UJV]/i; // "/SCU" as it is read
const LETTERS = { O: 0, o: 0, Q: 0, S: 5, s: 5, I: 1, l: 1, '|': 1, B: 8 };
/** What one SCU costs or brings on the card at the cargo terminal: "Ä27 , OOO/SCU" is 27,000. The sign in front of it is read as anything, so the number has to be whole and stand alone. Null when it can't be read for sure. */
function priceIn(lines, box) {
  const inside = ({ x, y, w, h }) => x + w / 2 >= box.x && x + w / 2 <= box.x + box.w && y + h / 2 >= box.y && y + h / 2 <= box.y + box.h;
  const found = (lines ?? []).filter((l) => PER.test(l.text) && inside(l)).map(({ text }) => {
    const [tail] = /[\dOoQSsIl|B][\dOoQSsIl|B.,]*$/.exec(text.slice(0, PER.exec(text).index).replace(/\s+/g, '')) ?? [''];
    const digits = tail.replace(/[A-Za-z|]/g, (c) => LETTERS[c]);
    return /^(?:\d{1,3}(?:[.,]\d{3})+|\d+)$/.test(digits) ? Number(digits.replace(/[.,]/g, '')) : null;
  });
  return new Set(found).size === 1 && found[0] > 0 ? found[0] : null;
}
/** A price that was read counts only near the reported one: a digit too many is no other price. */
const sane = (read, reported) => (read && (!reported || (read <= reported * SANE && read >= reported / SANE)) ? read : null);

// --- How much it was ---
/** So many SCU this sum makes at this price, or null when it doesn't come out even. `loads`: the station may have loaded it for the same payment. */
function evenly(paid, price, { loads = false } = {}) {
  if (!(paid > 0) || !(price > 0)) return null;
  const n = Math.round(paid / price);
  if (n >= 1 && Math.abs(paid - n * price) <= Math.max(1, Math.min(n * ROUNDED, EVEN * price))) return n;
  const m = Math.floor(paid / price);
  if (!loads || m < 1) return null;
  const { least, most } = feeOf(m);
  const rest = paid - m * price;
  return most < price && rest >= least && rest <= most ? m : null;
}
/** What it costs to have so much loaded, in the largest boxes and in the smallest. */
const feeOf = (scu) => { const n = Math.max(1, Math.round(scu)); return { least: autoLoad(n).fee, most: autoLoad(n, [1]).fee }; };
/** The goods this sum most likely bought, for the question: what they looked at first, then what comes out nearest to a whole amount. `room`: nobody buys more than their ship takes. */
function likely(paid, goods, { room = Infinity, looked = [], most = 3 } = {}) {
  return goods.map((g) => { const n = paid / g.price; return { id: g.id, name: g.name, scu: Math.max(1, Math.round(n)), n, off: Math.abs(n - Math.round(n)), first: looked.includes(g.id) }; })
    .filter((g) => g.n >= 1 - NEARLY && g.scu <= room).sort((a, b) => b.first - a.first || a.off - b.off || b.scu - a.scu).slice(0, most).map(({ id, scu }) => ({ id, scu }));
}

/**
 * What of the cargo aboard was sold for this sum: { goods: [{ id, scu }], sure, may }, `may` with the goods of every answer that fits. `lines` are those this place buys, each { id, scu, price, read }, `read` when the price was seen at the counter.
 * `sure` is false when more than one answer fits. Null when none does.
 */
function soldFor(got, lines) {
  const near = (worth) => worth > 0 && Math.abs(got - worth) / worth <= NEARLY;
  const all = sum(lines, (l) => l.scu * l.price);
  const seen = lines.filter((l) => l.read).flatMap((l) => { const n = evenly(got, l.price); return n && n <= l.scu ? [[{ id: l.id, scu: n }]] : Math.abs(got - l.scu * l.price) <= Math.max(1, l.scu * ROUNDED) ? [[{ id: l.id, scu: l.scu }]] : []; });
  const entire = [...lines.filter((l) => near(l.scu * l.price)).map((l) => [{ id: l.id, scu: l.scu }]), ...(lines.length > 1 && near(all) ? [lines.map((l) => ({ id: l.id, scu: l.scu }))] : [])];
  const part = lines.filter((l) => !l.read && got < l.scu * l.price).flatMap((l) => { const n = got / l.price; const m = Math.round(n); return m >= 1 && m < l.scu && Math.abs(n - m) <= EVEN ? [[{ id: l.id, scu: m }]] : []; });
  const [found] = [seen, entire, part].filter((x) => x.length);
  return found ? { goods: found[0], sure: found.length === 1, may: [...new Map(found.flat().map((g) => [g.id, g])).values()] } : null;
}

// --- What a saved notebook says ---
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v !== '';
const spot = (v) => (isObject(v) && isText(v.place) ? { place: v.place, system: isText(v.system) ? v.system : null } : null);
const time = (v, now) => (Number.isFinite(v) && v > 0 && v <= now + DAY ? v : null);
/** One line, or null when it makes no sense. */
function read(x, now) {
  if (!isObject(x) || !isText(x.id) || !(Number.isFinite(x.scu) && x.scu > 0 && x.scu <= TOP) || time(x.at, now) === null) return null;
  return { id: x.id, scu: round(x.scu), cost: Number.isFinite(x.cost) && x.cost >= 0 ? whole(x.cost) : null, shipId: isText(x.shipId) ? x.shipId : null, from: spot(x.from), at: x.at, by: isText(x.by) ? x.by : 'you' };
}
/** The open question, or null. */
function readAsk(x, now) {
  if (!isObject(x) || !KINDS.includes(x.kind) || time(x.at, now) === null || (x.kind !== 'gone' && !(Number.isFinite(x.sum) && x.sum > 0))) return null;
  const goods = (Array.isArray(x.goods) ? x.goods : []).filter((g) => isObject(g) && isText(g.id) && Number.isFinite(g.scu) && g.scu > 0).map(({ id, scu }) => ({ id, scu }));
  return { kind: x.kind, sum: x.kind === 'gone' ? null : x.sum, from: spot(x.from), shipId: isText(x.shipId) ? x.shipId : null, goods, at: x.at };
}

module.exports = { DAY, LINES, NEARLY, TOP, keyOf, add, off, priceIn, sane, evenly, feeOf, likely, soldFor, read, readAsk };
