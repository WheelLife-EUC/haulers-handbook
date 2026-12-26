'use strict';
const { whatIs } = require('../data/labels');

const DAY = 86400000;
const SIDE = 3; // as many things as fit side by side
const FULL = 7; // UEX stock codes: a terminal that takes no more
const EMPTY = 1; // and one that has nothing left

const canBuy = (o) => !o.old && o.stockCode !== EMPTY;
const canSell = (o) => !o.old && o.stockCode !== FULL;
/** Where to buy it: the best price of a shop that has some left, else the best there is. */
const toBuy = (e) => e.buy.find(canBuy) ?? e.buy[0] ?? null;

/** What one piece of small goods should bring at the best place, going by its size in the game files. */
const pieceOf = (e) => (e.piece && e.sell[0] ? { scu: e.piece, worth: e.sell[0].price * e.piece } : null);

/** An entry as one row in a list. */
const row = (e) => ({
  id: e.id, kind: e.kind, name: e.name, what: whatIs(e), size: e.size, grade: e.grade, itemClass: e.itemClass, maker: e.maker, illegal: !!e.illegal, lootable: !!e.lootable,
  sell: e.sell[0] ?? null, usualSell: e.usualSell, sells: e.sell.length, buy: toBuy(e), buys: e.buy.length,
  blueprintId: e.blueprintId, inShops: e.buy.length > 0 || !!e.cstoneSold, isNew: !!e.isNew,
});
/** Which of some things side by side is best at what: for each number the places of those that have the best one. None if there is nothing to compare. */
function bestOf(things, { high = [], low = [] }) {
  const best = {};
  for (const key of things.length ? [...high, ...low] : []) {
    const all = things.map((x) => x[key]).filter((n) => n != null);
    const top = (high.includes(key) ? Math.max : Math.min)(...all);
    best[key] = all.length > 1 && all.some((n) => n !== top) ? things.flatMap((x, i) => (x[key] === top ? [i] : [])) : [];
  }
  return best;
}
const options = (o) => (o && typeof o === 'object' ? o : {});
/** A name as somebody typed it, null for what is no text at all: "NaN" and "[object Object]" are not written down. */
const words = (x) => (typeof x === 'string' ? x.trim() : Number.isFinite(x) ? String(x) : x == null ? '' : null);

module.exports = { row, pieceOf, options, words, DAY, SIDE, canBuy, canSell, toBuy, bestOf };
