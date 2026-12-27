'use strict';
// Reads the Freight Manager, the screen beside every freight elevator: which goods lie in the store of the place. What the text reader saw goes in, amounts come out.
// The screen names two totals, "1/10000 SCU" of the store and "0/896 SCU" of the elevator. What was read counts as the whole list only when it adds up to them, so a list that was scrolled, searched or misread proves nothing.
const { fold, nearest, says } = require('./pages');

const TITLE = 'Freight Manager';
const ONLY = ['Select all shown', 'Unselect all shown', 'Raised', 'Lowered', 'Freight Elevator', 'Exit kiosk']; // words that hardly any other screen has
const WORDS = [...ONLY, 'Location', 'Personal Inventory', 'Search', 'Warehouse', 'Freight item validation failed. Please retry.'];
const REFUSED = 'Unable to store mission item(s) at this location';
const KINDS = ['Commodity', 'Commodities', 'Cargo', 'Container', 'Cargo container', 'Box', 'Cargo box']; // says what a thing is. Any other words under a name can be the title of a job
const LIFT = 1120; // SCU on the largest elevator. A store holds more

const DIGITS = '([\\dOoIl|][\\dOoIl|.,]*)';
const TOTAL = new RegExp(`(?:^|\\s)${DIGITS}\\s*/\\s*${DIGITS}\\s*SCU\\b`, 'i');
const FIGURE = new RegExp(`(?:^|\\s)${DIGITS}\\s*SCU$`, 'i');
const COUNT = /^(?:[x×]\s*(\d+)|(\d+)\s*[x×])$/i;
/** NaN for what is no plain number. */
const numberOf = (text) => { const t = text.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/,(?=\d{3}(?:\D|$))/g, ''); return /\d/.test(text) && /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : NaN; };
const round = (n) => Math.round(n * 1000) / 1000;
const sum = (rows) => round(rows.reduce((n, r) => n + r.scu, 0));

/** How far lines sink from left to right, because the screen is seen at an angle. */
function leanOf(words) {
  const all = words.filter((row) => row.length > 1).map((row) => [row[0], row.at(-1)].map(([, x, y, w, h]) => [x + w / 2, y + h / 2, h])).filter(([a, b]) => b[0] - a[0] > 3 * a[2]).map(([a, b]) => (b[1] - a[1]) / (b[0] - a[0])).sort((a, b) => a - b);
  return all.length ? all[all.length >> 1] : 0;
}

/** `goods` are the commodities, [{ id, name }], and `others` the names of everything else that can lie in a store. */
function createFreight({ goods, others = [] }) {
  const names = goods.map(({ id, name }) => ({ id, name, key: fold(name) }));
  const things = new Set(others.map(fold));
  const goodsNamed = (text) => nearest(text, names);
  const totalOf = (text) => { const [, used, room] = TOTAL.exec(text) ?? []; const [a, b] = [numberOf(used ?? ''), numberOf(room ?? '')]; return a <= b ? { used: a, room: b } : null; };

  /** Every line as what it is: a total, a figure, a count, a word of the screen, a name or some other text. */
  function piecesOf(lines, lean) {
    return lines.flatMap((l) => {
      const text = l.text.trim();
      const p = { text, x: l.x, right: l.x + l.w, y: l.y + l.h / 2 - lean * (l.x + l.w / 2), h: l.h };
      if (/\/\s*[\dOo]/.test(text) && /SCU/i.test(text)) return [{ ...p, is: 'word', total: totalOf(text) }];
      if (/^se[l1i|]ected\b/i.test(text) || [TITLE, REFUSED, ...WORDS].some((w) => says(l, w))) return [{ ...p, is: 'word' }];
      const n = COUNT.exec(text);
      if (n) return [{ ...p, is: 'count', n: Number(n[1] ?? n[2]) }];
      const f = FIGURE.exec(text);
      if (!f) return [{ ...p, is: 'text' }];
      const figure = { ...p, is: 'figure', scu: numberOf(f[1]) };
      return f.index > 0 ? [{ ...p, text: text.slice(0, f.index).trim(), is: 'text', own: figure }] : [figure];
    });
  }
  const isUnder = (a, b) => { const tall = Math.max(a.h, b.h); return b.y - a.y > tall * 0.5 && b.y - a.y < tall * 2.1 && Math.min(a.right, b.right) - Math.max(a.x, b.x) > Math.min(a.right - a.x, b.right - b.x) * 0.3; };
  const below = (a, all) => all.filter((b) => b !== a && isUnder(a, b)).sort((p, q) => p.y - q.y)[0] ?? null;

  /** Gives each name its thing. A long name can go on in a second line. */
  function nameThem(pieces) {
    for (const p of pieces) {
      if (p.is !== 'text') continue;
      const next = p.own ? null : below(p, pieces);
      const both = next?.is === 'text' ? goodsNamed(`${p.text} ${next.text}`) : null;
      const one = both ?? goodsNamed(p.text);
      if (both) { next.is = 'rest'; p.y = next.y; p.x = Math.min(p.x, next.x); p.right = Math.max(p.right, next.right); if (next.own) p.own = next.own; }
      if (one) Object.assign(p, { is: 'name', id: one.id }); else if (things.has(fold(p.text))) Object.assign(p, { is: 'name', id: null });
    }
    return pieces;
  }

  /** What belongs to a name: the figure beside it in its row, or what stands under it. Null without exactly one figure. */
  function rowOf(a, pieces) {
    const under = [];
    for (let p = below(a, pieces); p && ['text', 'figure', 'count'].includes(p.is) && under.length < 4; p = below(p, pieces)) under.push(p);
    const beside = [];
    for (const p of pieces.filter((x) => x !== a && x.is !== 'rest' && Math.abs(x.y - a.y) < Math.max(a.h, x.h) * 0.6 && x.x >= a.right).sort((p, q) => p.x - q.x)) { if (['name', 'word'].includes(p.is)) break; beside.push(p); }
    const its = [...under, ...(beside.some((p) => p.is === 'figure') ? beside : beside.filter((p) => p.is === 'count'))];
    const figures = [...(a.own ? [a.own] : []), ...its.filter((p) => p.is === 'figure')];
    const counts = its.filter((p) => p.is === 'count');
    if (figures.length !== 1 || !(figures[0].scu > 0) || counts.length > 1 || counts[0]?.n === 0) return null;
    const mine = its.every((p) => p.is !== 'text' || KINDS.some((k) => says(p, k)));
    return { id: a.id, mine, scu: figures[0].scu, n: counts[0]?.n ?? 1, x: (a.x + a.right) / 2, h: a.h, uses: figures[0] };
  }

  /** The player's own goods among the rows, and those of which a job has some too. */
  function goodsIn(rows) {
    const own = rows.filter((r) => r.id && r.mine);
    return { goods: [...Map.groupBy(own, (r) => r.id)].map(([id, its]) => ({ id, scu: sum(its) })).sort((a, b) => a.id.localeCompare(b.id)), left: [...new Set(rows.filter((r) => r.id && !r.mine).map((r) => r.id))].sort() };
  }
  /** What lies in the store: { sure, empty, goods: [{ id, scu }], left: [id] }. Not `sure`: at least this much. Null when it doesn't add up. */
  function storeOf(rows, stray, totals) {
    const [stores, lifts] = [totals.filter((t) => t.room > LIFT), totals.filter((t) => t.room <= LIFT)];
    if (stores.length !== 1 || lifts.length !== 1) return null;
    const [[{ used: store }], [{ used: lift }]] = [stores, lifts];
    const every = [...rows, { scu: store }, { scu: lift }];
    const same = (a, b) => Math.abs(a - b) <= (every.every((r) => Number.isInteger(r.scu)) ? 0.001 : 0.5); // a total may be rounded
    const counted = rows.map((r) => ({ ...r, scu: round(r.scu * r.n) }));
    for (const list of stray ? [] : rows.some((r) => r.n > 1) ? [counted, rows] : [rows]) { // nobody knows yet whether the figure beside a count is that of one box or of all
      if (!lift && same(sum(list), store)) return { sure: true, empty: !list.length, ...goodsIn(list) };
      if (!lift || !same(sum(list), store + lift)) continue;
      // The goods on the elevator stand on one side and those in the store on the other. Which side is which, the totals have to say, and in one way only.
      const all = list.toSorted((a, b) => a.x - b.x);
      const ways = new Map();
      for (let i = 0; i <= all.length; i++) {
        if (i && i < all.length && all[i].x - all[i - 1].x < all[i].h * 2) continue;
        const [left, right] = [all.slice(0, i), all.slice(i)];
        for (const [mine, others] of [[left, right], [right, left]]) if (same(sum(mine), store) && same(sum(others), lift)) { const got = goodsIn(mine); ways.set(JSON.stringify(got), got); }
      }
      return ways.size === 1 ? { sure: true, empty: false, ...[...ways.values()][0] } : null;
    }
    const some = goodsIn(rows);
    return !lift && some.goods.length && sum(rows) < store ? { sure: false, empty: false, ...some } : null;
  }

  /** `seen` is what the text reader found in the whole window of the game: { lines, words }. `refused`: the goods of a job that this elevator doesn't take. */
  function read({ lines = [], words = [] }) {
    const no = lines.some((l) => says(l, REFUSED));
    if (!lines.some((l) => says(l, TITLE)) || !(no || lines.some((l) => WORDS.some((w) => says(l, w)) || totalOf(l.text)))) return { here: false, store: null, refused: null };
    const pieces = nameThem(piecesOf(lines, leanOf(words)));
    if (no || lines.some((l) => says(l, WORDS.at(-1)))) return { here: true, store: null, refused: no ? [...new Set(pieces.filter((p) => p.id).map((p) => p.id))].sort() : null }; // the box with the error hides the list
    const rows = pieces.filter((p) => p.is === 'name').map((p) => rowOf(p, pieces)).filter(Boolean);
    const used = rows.map((r) => r.uses);
    if (new Set(used).size < used.length) return { here: true, store: null, refused: null }; // two names, one figure
    const stray = pieces.flatMap((p) => (p.is === 'figure' ? [p] : p.own ? [p.own] : [])).some((f) => !used.includes(f));
    return { here: true, store: storeOf(rows, stray, pieces.map((p) => p.total).filter(Boolean)), refused: null };
  }
  /** Is it this screen that the mouse rests on? `lines` are only what stands around it, so this is only a reason to look at the whole. Says which words gave it away, or ''. */
  function signs(lines) {
    const found = lines.map((l) => [TITLE, ...ONLY].find((w) => says(l, w)) ?? (totalOf(l.text) ? 'total' : null)).filter(Boolean); // one for each line: "Select all shown" is near "Unselect all shown"
    return found.includes(TITLE) || found.length > 1 ? [...new Set(found)].sort().join(' ') : '';
  }
  return { read, signs };
}

module.exports = { createFreight };
