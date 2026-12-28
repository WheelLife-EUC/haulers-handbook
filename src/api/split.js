'use strict';
// Splitting the money: the one in hand, the last finished ones, and the sums the helper knows already. The names stay in the notebook on this PC.
const { randomUUID } = require('node:crypto');
const { KEEP, read, readDone, splitOf, chatOf } = require('../data/split');

module.exports = (ctx) => {
  const { book, now } = ctx;
  const EMPTY = { came: null, people: [], holder: null, cut: null };
  const inHand = () => book.get().split ?? EMPTY;
  const put = (x, done = book.get().splits) => { book.setSplit(x?.people.length || x?.came != null ? x : null, done); ctx.emit('book', null); };

  /** What the helper knows to have come in: { key, sum, at, what, ... }. A loop is counted without its goods, so what somebody paid for these is in it already. */
  function known() {
    const { last } = ctx.api.sessions(); const sold = ctx.api.tradeLog().rows.find((r) => r.way === 'sell'); const f = ctx.api.followed();
    return [
      f?.loop?.made > 0 && { key: 'loop', sum: Math.round(f.loop.made), at: null },
      f && !f.loop && f.sold?.sum > 0 && { key: 'run', sum: Math.round(f.sold.sum), at: null },
      last?.earned > 0 && { key: 'session', sum: Math.round(last.earned), at: last.ended },
      sold?.sum > 0 && { key: 'log', sum: Math.round(sold.sum), at: sold.at, name: sold.name },
    ].filter(Boolean);
  }
  /** The names used last, the newest first, without those who are in already. */
  const names = (it, done) => { const all = new Map(done.flatMap((x) => x.people).map((p) => [p.name.toLowerCase(), p.name])); for (const p of it.people) all.delete(p.name.toLowerCase()); return [...all.values()].slice(0, 12); };
  /** { came, costs, rest, holder, cut, people: [{ name, paid, share, part, due }], payments: [{ from, to, sum }], text, ready, names, known, done: [the same with id and at] } */
  function split() {
    const it = splitOf(inHand()); const done = book.get().splits;
    return { ...it, text: chatOf(it), ready: it.came !== null && it.people.length > 1, names: names(it, done), known: known(), done: done.map((x) => ({ id: x.id, at: x.at, ...splitOf(x), text: chatOf(x) })) };
  }
  /** The whole split as it stands on the page. Gives back what stood there before, which takes it back. */
  function splitPut(x) { const before = inHand(); put(read(x) ?? EMPTY); return before; }
  function addSplit() {
    const it = inHand();
    if (it.people.length < 2) throw new Error('It takes two people to split something.');
    if (it.came === null) throw new Error('Type in what came in first.');
    const line = { ...it, id: randomUUID().slice(0, 8), at: now() };
    put(null, [line, ...book.get().splits].slice(0, KEEP));
    return line;
  }
  function splitDrop(id) { const line = book.get().splits.find((x) => x.id === id) ?? null; if (line) put(book.get().split, book.get().splits.filter((x) => x !== line)); return line; }
  function splitBack(x) { const line = readDone(x, now()); if (line && !book.get().splits.some((o) => o.id === line.id)) put(book.get().split, [...book.get().splits, line].sort((a, b) => b.at - a.at).slice(0, KEEP)); }
  /** A new one with the same people and shares. */
  function splitAgain(id) { const line = book.get().splits.find((x) => x.id === id); return line ? splitPut({ ...line, came: null, people: line.people.map((p) => ({ ...p, paid: 0 })) }) : null; }

  return { api: { split, splitPut, addSplit, splitDrop, splitBack, splitAgain }, hover: {} };
};
