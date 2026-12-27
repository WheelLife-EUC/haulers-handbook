'use strict';
// Reads the terminal of a refinery: how long an order still takes, and what comes back from it. What the text reader saw goes in, times and amounts come out.
// The words are those the game itself has for that terminal. Nobody has shown the page yet, so where they stand is not known: a value counts only when it is the only one that can belong to its word, and everything else is left out.
const { fold, nearest, says } = require('./pages');
const { sameRow } = require('./layout');

// Words that no other screen has. Two of them make the page
const ONLY = ['Refinement Center', 'Setup Work Order', 'Stop & Collect', 'Materials Yielded (cSCU)', 'Materials Selected', 'Refinery Capacity', 'Material Specializations', 'Processing Selection, Yield and Costs', 'Raw Materials', 'Select Material Location', 'Cancel Work Order?', 'Work Order Accepted', 'Work Order Complete'];
const [LEFT, TAKES, COST, YIELDED, SELECTED] = ['Time Remaining', 'Processing Time', 'Total Cost', 'Materials Yielded (cSCU)', 'Materials Selected'];
const OTHERS = ['QTY', 'Quality', 'Refine', 'Done', 'To Do']; // the columns that can stand beside "Yield"
const METHODS = ['Pyrometric Chromalysis', 'Gaskin Process', 'XCR Reaction', 'Ferron Exchange', 'Electrostarolysis', 'Cormack Method', 'Dinyx Solventation', 'Thermonatic Deposition', 'Kazen Winnowing'];
const [SECOND, MINUTE, HOUR, DAY] = [1000, 60000, 3600000, 86400000];
const LONGEST = 7 * DAY;

const middle = (l) => l.y + l.h / 2;
const center = (l) => l.x + l.w / 2;
const right = (l) => l.x + l.w;
const noughts = (text) => text.replace(/(?<=\d)[Oo]|[Oo](?=[\dOo]*\d)/g, '0');

/**
 * "1d 2h 3m 4s", "2h 05m" or "02:05:10" → { ms, step }, `step` being the smallest unit that was said. "05:10" can be hours or minutes, and hours alone lost something: null.
 */
function timeOf(text) {
  const t = noughts(String(text).trim());
  const clock = /^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(t);
  const said = clock ? null : /^(?=\d)(?:(\d{1,2}) ?d(?:ays?)?[ ,]*)?(?:(\d{1,3}) ?h(?:(?:ou)?rs?)?[ ,]*)?(?:(\d{1,2}) ?m(?:ins?|inutes?)?[ ,]*)?(?:(\d{1,2}) ?s(?:ecs?|econds?)?)?$/i.exec(t);
  const got = clock ?? said;
  if (!got) return null;
  const [d, h, m, s] = got.slice(1).map((x) => (x === undefined ? null : Number(x)));
  if ((m === null && s === null) || (h !== null && m === null) || (d !== null && h === null) || m > (h === null ? 99 : 59) || s > 59 || (d !== null && h > 23)) return null;
  const ms = (d ?? 0) * DAY + (h ?? 0) * HOUR + (m ?? 0) * MINUTE + (s ?? 0) * SECOND;
  return ms > 0 && ms <= LONGEST ? { ms, step: s === null ? MINUTE : SECOND } : null;
}
const WHOLE = /^(?:\d{1,3}(?:,\d{3})+|\d+)$/;
const whole = (text) => { const t = noughts(text.trim()); return WHOLE.test(t) ? Number(t.replaceAll(',', '')) : null; };
/** "¤12,345", "12,345 aUEC". A sign that was read as a digit makes a sum that nobody pays, and only the very same sum counts. */
const costOf = (text) => whole(text.replace(/\s+/g, '').replace(/^[^\d.,]/, '').replace(/a?uec$/i, ''));
/** "1,536" or "1,536 cSCU" → 1536. */
const partsOf = (text) => whole(text.replace(/ ?[c(][s5]cu$/i, ''));

/** `goods` are what goes in and what comes out: [{ key: folded name, to: id of what it is refined to, null for waste, undefined where nobody knows }]. */
function createRefinery({ goods }) {
  const names = [...new Map(goods.map((g) => [g.key, g])).values()];
  const isWord = (l, word) => says(l, word);
  /** The one value that belongs to a word, { value, at }: in the same line, beside it or right below it. Null without exactly one. */
  function valueOf(label, lines, parse) {
    const l = label.line;
    if (label.rest) { const value = parse(label.rest); return value === null ? null : { value, at: l }; }
    const beside = lines.filter((x) => x !== l && sameRow(x, l) && x.x >= right(l) - l.h / 2 && x.x - right(l) < l.h * 20).sort((a, b) => a.x - b.x)[0];
    const below = lines.filter((x) => x !== l && middle(x) - middle(l) > l.h * 0.6 && middle(x) - middle(l) < Math.max(l.h, x.h) * 2.5 && Math.min(right(x), right(l)) - Math.max(x.x, l.x) > 0).sort((a, b) => a.y - b.y)[0];
    const all = [beside, below].filter(Boolean).map((x) => ({ x, value: parse(x.text) })).filter((v) => v.value !== null);
    return all.length === 1 ? { value: all[0].value, at: all[0].x } : null;
  }
  /** Each place where a word stands, alone or with its value behind it in one line. */
  const labelsOf = (word, lines) => lines.flatMap((line) => {
    if (isWord(line, word)) return [{ line }];
    const parts = line.text.trim().split(/\s+/); const n = word.split(' ').length;
    return parts.length > n && isWord({ text: parts.slice(0, n).join(' ') }, word) ? [{ line, rest: parts.slice(n).join(' ').replace(/^[:\s]+/, '') }] : [];
  });

  /**
   * What comes back, [{ id, scu }], out of the table on the page. Each number in its column has to have a name, and each name its number, else null: half of an order would look like all of it.
   */
  function goodsOf(lines) {
    const given = lines.filter((l) => isWord(l, YIELDED));
    const chosen = lines.filter((l) => isWord(l, SELECTED));
    const inParts = lines.some((l) => /^\(?[c(][s5]cu\)?$/i.test(l.text.trim()));
    const heads = given.length ? given : chosen.length === 1 && inParts ? lines.filter((l) => isWord(l, 'Yield') && sameRow(l, chosen[0])) : [];
    if (heads.length !== 1) return null;
    const [head] = heads;
    const row = lines.filter((l) => sameRow(l, head));
    const columns = [head, ...row.filter((l) => OTHERS.some((w) => isWord(l, w)))];
    const left = Math.min(head.x, ...row.filter((l) => isWord(l, SELECTED)).map((l) => l.x)) - head.h * 3;
    const under = lines.filter((l) => middle(l) > middle(head) + head.h * 0.6 && center(l) > left);
    const isNumber = (l) => /^[\dOo][\dOo.,]*(?: ?[c(][s5]cu)?$/i.test(l.text.trim());
    const named = under.map((line) => ({ line, good: isNumber(line) ? null : nearest(line.text, names) })).filter((x) => x.good);
    if (!named.length) return null;
    let last = Math.max(...named.map((x) => middle(x.line)));
    const reach = named[0].line.h * 40;
    const inColumn = (l) => columns.toSorted((a, b) => Math.abs(center(a) - center(l)) - Math.abs(center(b) - center(l)))[0] === head;
    const numbers = []; // down to the first gap: one right below the last name has lost its own
    for (const l of under.filter((x) => isNumber(x) && inColumn(x)).sort((a, b) => a.y - b.y)) { if (middle(l) > last + l.h * 4) break; numbers.push(l); last = Math.max(last, middle(l)); }
    const sums = new Map();
    const used = new Set();
    for (const { line, good } of named) {
      const its = numbers.filter((l) => sameRow(l, line) && l.x > line.x && l.x - right(line) < reach);
      const n = its.length === 1 ? partsOf(its[0].text) : null;
      if (n === null || good.to === undefined || used.has(its[0])) return null;
      used.add(its[0]);
      if (good.to && n) sums.set(good.to, (sums.get(good.to) ?? 0) + n);
    }
    if (used.size < numbers.length || !sums.size) return null;
    return [...sums].map(([id, n]) => ({ id, scu: n / 100 })).sort((a, b) => b.scu - a.scu || a.id.localeCompare(b.id));
  }

  /**
   * `seen` is what the text reader found in the whole window of the game: { lines }.
   * → { here, orders: [{ left, step, goods }], quote: { time, step, cost, goods, method } | null, offered, accepted }
   * An order runs, and a quote is only what the terminal offers: `offered` says that one stands there, also when it could not be read. The goods are null where they were not read whole, or where nobody can say to which order they belong.
   */
  function read({ lines = [] }) {
    const none = { here: false, orders: [], quote: null, offered: false, accepted: false };
    if (new Set(lines.map((l) => ONLY.find((w) => isWord(l, w))).filter(Boolean)).size < 2) return none;
    const running = labelsOf(LEFT, lines);
    const offers = labelsOf(TAKES, lines);
    const times = running.map((label) => valueOf(label, lines, timeOf));
    const places = times.map((t) => t?.at).filter(Boolean);
    const sure = times.every(Boolean) && new Set(places).size === places.length;
    const goods = running.length + offers.length === 1 ? goodsOf(lines) : null;
    const orders = sure ? times.map(({ value }) => ({ left: value.ms, step: value.step, goods })) : [];
    const time = offers.length === 1 ? valueOf(offers[0], lines, timeOf)?.value : null;
    const costs = labelsOf(COST, lines).map((label) => valueOf(label, lines, costOf)?.value);
    const methods = METHODS.filter((m) => lines.some((l) => isWord(l, m)));
    const quote = time ? { time: time.ms, step: time.step, cost: costs.length === 1 ? costs[0] || null : null, goods, method: methods.length === 1 ? methods[0] : null } : null;
    return { here: true, orders, quote, offered: offers.length > 0, accepted: lines.some((l) => isWord(l, 'Work Order Accepted')) };
  }
  /** Is it this terminal that the mouse rests on? Only a reason to look at the whole page. Says which words gave it away, or ''. */
  const signs = (lines) => [...new Set(lines.map((l) => [...ONLY, LEFT, TAKES].find((w) => isWord(l, w))).filter(Boolean))].sort().join(' ');
  return { read, signs };
}

const SLACK = 4 * SECOND; // between two looks, for the time the reading itself takes

/**
 * What two looks in a row agree on. see(found, at) → { orders: [{ until, step, goods }], quote, accepted }.
 * The time of an order runs down, so both looks have to come to the same end. A quote stands still. It is undefined while none is on the page, and null while the one that is there isn't sure.
 */
function createOrderWitness() {
  let last = null;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return {
    see(found, at) {
      const orders = found.orders.map(({ left, step, goods }) => ({ until: at + left, step, goods })).sort((a, b) => a.until - b.until);
      const agree = !!last && last.orders.length === orders.length && orders.every((o, i) => Math.abs(o.until - last.orders[i].until) <= Math.max(o.step, last.orders[i].step) + SLACK && same(o.goods, last.orders[i].goods));
      const quote = !found.offered ? undefined : found.quote && same(found.quote, last?.quote) ? found.quote : null;
      last = { orders, quote: found.quote };
      return { orders: agree ? orders : [], quote, accepted: found.accepted };
    },
  };
}

const NEXT = 2500; // between two looks
const SURE = 700; // before the look that has to say the same
const ENOUGH = 60; // looks in a row, then it waits until the mouse rests on the page again
const LATER = 3000; // so long the same words don't make it look again, when they stood on another screen

/**
 * Looks at the terminal of a refinery as long as it is open in the game, in the way freightreader.js looks at a store: each second time in another size, for the same misreading hardly comes back then.
 * `take(facts)` hears what two looks agreed on and may answer with a card for `show`.
 */
function createRefineryReader({ signs, read, take, show, may, now = Date.now, next = NEXT, sure = SURE, enough = ENOUGH, later = LATER }) {
  let visit = null;
  let missed = { words: '', at: -Infinity };
  async function look(v) {
    if (v !== visit) return;
    if (!may()) { visit = null; return; }
    v.small = !v.small;
    const at = now(); // when the picture was taken, not when it had been read
    const found = await Promise.resolve().then(() => read(v.small)).catch(() => null);
    if (v !== visit) return;
    if (!may()) { visit = null; return; }
    if (!found?.here) {
      if (!found || !v.seen || v.gone) { visit = null; missed = { words: v.words, at: now() }; return; }
      v.gone = true; // one look can fail while the page moves
      v.timer = setTimeout(look, sure, v);
      return;
    }
    [v.seen, v.gone] = [true, false];
    let got = null;
    try { got = take(v.witness.see(found, at)); } catch (err) { console.error('What the refinery said could not be written down:', err.message); }
    if (got?.lines.length) show(got);
    if (++v.looks >= enough) { visit = null; return; }
    v.timer = setTimeout(look, v.looks % 2 ? sure : next, v);
  }
  return {
    /** Hears every reading at the mouse. */
    saw(lines) {
      if (visit || !may()) return;
      const words = signs(lines);
      if (!words || (words === missed.words && now() - missed.at < later)) return;
      look(visit = { words, witness: createOrderWitness(), looks: 0, small: true, seen: false, gone: false, timer: null });
    },
    stop() { clearTimeout(visit?.timer); visit = null; },
    open: () => !!visit,
  };
}

module.exports = { createRefinery, createOrderWitness, createRefineryReader, timeOf };
