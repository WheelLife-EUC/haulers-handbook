'use strict';
// Orders at a refinery that the helper read off the terminal: each gets a timer by itself, once, and when it was fetched its goods go to where they are now.
// The game says nothing about them, so whatever could not be read is left out: an order without its goods is only a timer.
const { createRefinery } = require('../hover/refinery');
const { fold } = require('../hover/pages');
const { norm } = require('../data/text');

const MINUTE = 60000;
const CLOSE = 1.5 * MINUTE; // two readings of one order come to the same end within this
const TYPED = 5 * MINUTE; // and what the player typed in after they had looked, within this
const OFFER = 10 * MINUTE; // so long a quote can still become an order
const OPEN = 15000; // so long after the last look what is paid is paid to the refinery
const LETTERS = 80; // of a timer, as in timers.js
const PART = 0.95; // of an order. When so much more lies in the store, it was put there
const WASTE = 'inert materials';

const isOrder = (t) => /refin/i.test(t.text);
const placeIn = (t) => / at (.+)$/.exec(t.text)?.[1] ?? null; // as orderAt() in shared-mine-2.mjs
const round = (n) => Math.round(n * 100) / 100;
const num = (n) => round(n).toLocaleString('en-US');
const goodsOf = (load) => (load ? [{ id: load.id, scu: load.scu }, ...(load.more ?? [])] : []);
const loadOf = (goods) => { const [first, ...more] = goods ?? []; return first ? { ...first, ...(more.length && { more }) } : null; };
const lasts = (ms) => { const all = Math.max(1, Math.round(ms / MINUTE)); const [h, m] = [Math.floor(all / 60), all % 60]; return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' '); };

module.exports = (ctx) => {
  let made = null;
  let readAt = null; // when an order was read last
  ctx.ordersSeen = () => readAt;
  function screen() {
    if (made?.of !== ctx.m.ores) {
      const { byId, list } = ctx.m.catalog;
      const to = new Map(); // what goes in or comes out -> what comes out
      for (const o of ctx.m.ores) if (o.refinedId) for (const id of [o.rawId, o.refinedId]) if (id) to.set(id, o.refinedId);
      const goods = list.filter((e) => e.kind === 'commodity').flatMap((e) => [e, ...(e.also ?? [])].map(({ name }) => ({ key: fold(name), to: norm(e.name) === WASTE ? null : to.get(e.id) })));
      made = { of: ctx.m.ores, names: byId, ...createRefinery({ goods }) };
    }
    return made;
  }
  const nameOf = (id) => ctx.m.catalog.byId.get(id)?.name ?? id;
  /** Only the game can tell at which refinery they stand. */
  const placeNow = () => { const here = ctx.game?.here(); return here?.live && here.at && !here.around ? ctx.shop.short(here.at) : null; };
  function textOf(goods, place) {
    const at = place ? ` at ${place}` : '';
    const said = (goods ?? []).map((g) => `${num(g.scu)} SCU ${nameOf(g.id)}`);
    for (let n = said.length; n > 0; n--) { const text = `Refinery order of ${said.slice(0, n).join(', ')}${n < said.length ? ` and ${said.length - n} more` : ''}${at}`; if (text.length <= LETTERS) return text; }
    return `Refinery order${at}`.slice(0, LETTERS);
  }
  /** The load that the tab Sell counts with: an order brings its goods there as soon as it runs, as when it is typed in. */
  function count(goods, by) {
    const load = { ...ctx.settings.get().stripped };
    for (const { id, scu } of goods) { const n = round((load[id] ?? 0) + by * scu); if (n > 0) load[id] = n; else delete load[id]; }
    ctx.api.setSettings({ stripped: Object.keys(load).length ? load : null });
  }

  const own = new Map(); // a timer that was started here -> { until, place, goods }. Whose timer is gone, that one the player has taken away, and it stays away
  let quote = null; // what the terminal offered last, { time, cost, goods, method, at }
  let fee = null; // what an order that runs already costs: { cost, at }. Its money comes a moment later
  let seenAt = -Infinity;
  const fits = (a, b) => a === null || b === null || a === b;
  const alike = (a, b) => !a || !b || JSON.stringify(a) === JSON.stringify(b);

  /** Starts the timer of an order, or gives the one that is there its goods. `taken` are timers that belong to other orders of the same page. Answers with its text when something is new. */
  function begin({ until, goods }, taken = new Set(), offer = null) {
    const place = placeNow();
    const now = ctx.now();
    if (until <= now) return null;
    const all = ctx.api.timers();
    for (const [id, x] of own) if (!taken.has(id) && Math.abs(x.until - until) < CLOSE && fits(x.place, place) && alike(x.goods, goods)) {
      taken.add(id);
      const t = all.find((y) => y.id === id);
      if (!t || x.goods || !goods) return null;
      const text = textOf(goods, x.place ?? place);
      ctx.book.setTimers(ctx.book.get().timers.map((y) => (y.id === id ? { ...y, text, load: loadOf(goods) } : y)));
      own.set(id, { ...x, goods });
      ctx.refined.fill(id, { goods, place });
      count(goods, 1);
      return text;
    }
    const other = all.find((t) => !own.has(t.id) && !taken.has(t.id) && isOrder(t) && Math.abs(t.until - until) < TYPED && fits(placeIn(t), place));
    if (other) { taken.add(other.id); return null; }
    const text = textOf(goods, place);
    const t = ctx.api.addTimer(text, (until - now) / MINUTE, false, loadOf(goods)).find((x) => !all.some((y) => y.id === x.id));
    if (!t) return null;
    own.set(t.id, { until, place, goods });
    ctx.next?.refining(!!offer);
    ctx.refined.add({ key: t.id, goods: goods ?? [], place, ...(offer && { cost: offer.cost, time: offer.time, method: offer.method }) });
    readAt = now;
    taken.add(t.id);
    if (goods) count(goods, 1);
    return text;
  }
  /** What was offered has begun just now. */
  function placed() {
    const q = quote;
    quote = null;
    fee = q.cost ? { cost: q.cost, at: ctx.now() } : null;
    return begin({ until: ctx.now() + q.time, goods: q.goods }, new Set(), q);
  }

  const WRONG = "Wrong? Remove it in the helper's window, under Mining and salvage, Refine.";
  const saysOf = (q) => [q?.method, q?.cost && `${num(q.cost)} aUEC`].filter(Boolean).join(', ');
  /** `facts` are what two looks at the terminal agreed on, see createOrderWitness(). The answer is a card, or null when nothing is new. */
  function takeRefinery({ orders, quote: offer, accepted }) {
    const now = ctx.now();
    seenAt = now;
    if (offer !== undefined) quote = offer && { ...offer, at: now }; else if (quote && now - quote.at > OFFER) quote = null;
    const lines = [];
    const add = (text, until, q) => { if (text) lines.push(text, `Ready in ${lasts(until - now)}`, ...[saysOf(q)].filter(Boolean)); };
    try {
      ctx.book.once(() => {
        if (accepted && quote) { const q = quote; add(placed(), now + q.time, q); }
        const taken = new Set();
        for (const o of orders) {
          const q = quote && !o.goods && orders.length === 1 && quote.goods && o.until - quote.time >= quote.at - CLOSE && o.until - quote.time <= now + CLOSE ? quote : null; // it began after it was offered, so it is that one
          if (q) [quote, fee] = [null, q.cost ? { cost: q.cost, at: now } : null];
          add(begin(q ? { ...o, goods: q.goods } : o, taken, q), o.until, q);
        }
      });
    } catch (err) { return lines.length ? card(lines) : { ok: false, title: 'No timer for this order', lines: [err.message], unsure: [] }; } // there are 30 already
    return lines.length ? card(lines) : null;
  }
  const card = (lines) => ({ ok: true, title: 'The helper counts this order down', lines: [...lines, WRONG], unsure: [] });

  ctx.orders = {
    /** Money went. True when it went to the refinery, so that nobody asks what was bought with it. */
    paid(sum) {
      const now = ctx.now();
      if (!(sum > 0) || !ctx.settings.get().readRefinery) return false;
      if (fee && fee.cost === sum && now - fee.at < OFFER) { fee = null; return true; }
      if (quote?.cost === sum && now - quote.at < OFFER) {
        const { time } = quote;
        let text = null;
        try { text = ctx.book.once(placed); } catch { /* there are 30 timers already */ }
        if (text) ctx.emit('note', `Your refinery order is ready in ${lasts(time)}. The helper tells you.`);
        return true;
      }
      return now - seenAt < OPEN;
    },
    /** So much came into the store of a place, [[id, scu]]. An order that was ready there and gave just that has been fetched. → how many */
    arrived(moves, { short }) {
      const left = new Map(moves.filter(([, scu]) => scu > 0));
      let n = 0;
      for (const t of ctx.api.timers()) {
        const goods = goodsOf(t.load);
        if (!t.over || !isOrder(t) || !goods.length || placeIn(t) !== short || !goods.every((g) => (left.get(g.id) ?? 0) >= g.scu * PART)) continue;
        for (const g of goods) left.set(g.id, left.get(g.id) - g.scu);
        ctx.api.removeTimer(t.id);
        n++;
      }
      return n;
    },
  };

  let last = null; // what the last answer did, for "Undo"
  /** The player fetched an order: `to` is 'ship', or 'store' for the store of `place`. Its goods are written down there, and its timer goes. */
  function orderTaken(id, to, place = null) {
    const t = ctx.api.timers().find((x) => x.id === id);
    const goods = goodsOf(t?.load);
    if (!goods.length || !['ship', 'store'].includes(to) || (to === 'store' && !place)) return false;
    return ctx.book.once(() => {
      const { stash } = ctx.book.get();
      if (to === 'ship') for (const g of goods) ctx.hold.put({ ...g, by: 'refinery' });
      else for (const g of goods) {
        const read = stash.find((s) => s.entryId === g.id && norm(s.place) === norm(place) && s.readAt > t.until && s.amount >= g.scu); // the Freight Manager has shown it there since
        if (!read) ctx.api.addStash(nameOf(g.id), place, g.scu, g.id);
      }
      ctx.api.removeTimer(id);
      last = { t, to, goods, stash };
      ctx.emit('book', null);
      return true;
    });
  }
  function undoOrderTaken() {
    if (!last) return false;
    const { t, to, goods, stash } = last;
    last = null;
    ctx.book.once(() => {
      ctx.api.restoreTimer(t);
      if (to === 'ship') for (const g of goods) ctx.hold.take(g); else ctx.book.setStash(stash);
    });
    ctx.emit('book', null);
    return true;
  }
  return { api: { orderTaken, undoOrderTaken }, hover: { orderSigns: (lines) => screen().signs(lines), seeRefinery: (seen) => screen().read(seen), takeRefinery } };
};
