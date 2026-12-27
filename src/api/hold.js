'use strict';
// What is aboard the player's ship. The game doesn't tell it, so it is worked out from the money: what they pay or get where goods are traded, the price their mouse rested on, and the run they follow. One payment is one change. What doesn't come out clearly is asked, once and only in the window.
const { DAY, LINES, NEARLY, TOP, add, off, priceIn, sane, evenly, feeOf, likely, soldFor, keyOf } = require('../data/hold');
const { above } = require('../data/trade');
const { take: takeOff } = require('../data/sold');
const { norm } = require('../data/text');
const { keyOf: keyOfPlace } = require('../data/travel');
const { words } = require('./shape');

const MIN = 60000;
const LOOKED = 5 * MIN; // so long what the mouse rested on may be what they buy
const SAME = 10 * MIN; // so long a tick by hand and a payment can be the same thing
const LARGE = 20000; // aUEC. A smaller sum could be anything, so nobody is asked about it
const JOB = MIN; // so long after a job its pay may still come
const SEAT = 10000; // whoever died so soon after they flew it died in it
const LITTLE = 0.1; // of a purchase. Less than that is not the rest of it

module.exports = (ctx) => {
  const { book, now } = ctx;
  const on = () => ctx.settings.get().cargoLog;
  const list = () => book.get().hold;
  const nameOf = (id) => ctx.m.catalog.byId.get(id)?.name ?? null;
  const calledSo = (id) => nameOf(id) ?? id.replace(/^commodity\|/, '').replace(/\b[a-z]/g, (c) => c.toUpperCase()); // while the lists are not here
  const shipNow = () => ctx.coach.player().shipId;
  /** Cargo bought before anybody knew their ship is in the one they have now. */
  const isAboard = (x, shipId = shipNow()) => x.shipId === null || x.shipId === shipId;
  const near = (sum, of) => of > 0 && Math.abs(sum - of) / of <= NEARLY;

  const looked = new Map(); // goods -> { at, spot, price }: the price is null when it could not be read. What one shop asks says nothing about the next
  let gear = null; // the thing for sale that the mouse rested on last, { id, at }: then the money may have gone for that
  let recent = []; // what was written down lately: { id, scu, sum, way, by, place, at, left }
  let jobAt = -Infinity; // when a job was tracked last
  let flew = null; // { shipId, at }: when they last sat at the controls of their ship
  let died = null; // the death that was asked about
  let last = null; // what the last press in the window did, for "Undo"
  const marks = new Map(); // a line of the run they follow -> what its tick did

  // --- Changes, each as { plus, minus, note }, so that it can be taken back ---
  const none = () => ({ plus: [], minus: [], note: null, log: [] });
  function plus(d, x) { if (x.scu > 0 && (list().length < LINES || list().some((y) => keyOf(y) === keyOf(x)))) { book.setHold(add(list(), x)); d.plus.push(x); } return d; }
  /** Out of the ship they are in, first what is known to lie in it. */
  function minus(d, { id, scu, shipId = shipNow() }) {
    let rest = scu;
    for (const ship of new Set([shipId, null])) { const { list: left, took } = off(list(), { id, scu: rest, shipId: ship }); if (took) { book.setHold(left); d.minus.push(took); rest -= took.scu; } }
    return d;
  }
  /** A whole line. */
  function drop(d, x) { book.setHold(list().filter((y) => y !== x)); d.minus.push(x); }
  /** Into the trade log. A sale has what the goods that went off the list had cost, as long as all of them were on it, and where they came from. */
  function logged(d, x, { minus: gone } = none()) {
    const whole = gone.length > 0 && gone.reduce((n, y) => n + y.scu, 0) >= x.scu - 0.01 && gone.every((y) => y.cost !== null);
    const line = x.scu > 0 ? ctx.trades.add({ ...x, cost: whole ? gone.reduce((n, y) => n + y.cost, 0) : null, from: gone.find((y) => y.from)?.from.place ?? null }) : null;
    if (line) d.log.push(line);
    return line;
  }
  function reverse(d) {
    ctx.trades.off(d.log);
    for (const x of d.plus) book.setHold(off(list(), x).list);
    for (const x of d.minus) book.setHold(add(list(), x));
    recent = recent.filter((r) => !d.note?.includes(r));
  }
  const weight = (d) => d.minus.reduce((n, x) => n + x.scu, 0);
  function lately(what) { const x = { ...what, at: now() }; recent = [...recent.filter((r) => Math.abs(x.at - r.at) < SAME), x]; return x; }
  const known = ({ way, id = null, place = null }) => recent.filter((r) => r.way === way && Math.abs(now() - r.at) < SAME && (!id || r.id === id) && (!place || r.place === place));

  // --- The question ---
  const asked = () => { const { holdAsk: q } = book.get(); return q && Math.abs(now() - q.at) < DAY ? q : null; };
  /** Only one is open. The larger sum of two payments stays, and what became of their ship goes before both. */
  function ask(q) {
    const old = asked();
    if (old && ((old.kind === 'gone' && q.kind !== 'gone') || (old.kind === q.kind && old.sum > q.sum))) return;
    book.setHoldAsk({ sum: null, from: null, goods: [], shipId: shipNow(), at: now(), ...q });
  }

  // --- What the mouse rested on ---
  const spotNow = (here = ctx.game.here()) => here?.at ?? here?.path ?? '';
  const seenLately = ({ at }) => Math.abs(now() - at) < LOOKED;
  /** Each thing the hover panel knew, with the lines around it. */
  function lookedAt({ id, box }, lines) {
    const e = ctx.m.catalog.byId.get(id);
    if (e?.kind !== 'commodity') { if (e && e.kind !== 'ship') gear = { id, at: now() }; return; }
    const price = box ? priceIn(lines, box) : null;
    if (!box?.own && !price) return; // only its name, on a job or in a list
    const old = looked.get(id);
    const spot = spotNow();
    looked.set(id, { at: now(), spot, price: price ?? (old?.spot === spot && seenLately(old) ? old.price : null) }); // the next look may read it worse
  }

  // --- Money ---
  /** What is traded where they stand, with the price that counts: seen at the counter, else reported. Of an outpost the game may name no more than its moon, then all on it count, and the place is that moon. */
  function goodsAt(here, side) {
    const at = new Map();
    const about = here.around ? keyOfPlace(here.at.split(', ')[0]) : null;
    const isOn = (o) => about !== null && o.system === here.system && o.place.split(', ').slice(1).map(keyOfPlace).includes(about);
    const isHere = (o) => { const key = `${o.system}|${o.place}`; if (!at.has(key)) at.set(key, ctx.next.isAt(o, here) || isOn(o)); return at.get(key); };
    return ctx.m.catalog.list.filter((e) => e.kind === 'commodity').flatMap((e) => {
      const offers = e[side].filter((o) => o.price > 0 && isHere(o)).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
      if (!offers.length) return [];
      const look = looked.get(e.id);
      const isSeen = !!look && look.spot === spotNow(here) && seenLately(look);
      const read = isSeen ? sane(look.price, offers[0].price) : null;
      return [{ id: e.id, name: e.name, price: read ?? offers[0].price, read: !!read, looked: isSeen, from: { place: new Set(offers.map((o) => o.place)).size > 1 ? here.at : offers[0].place, system: here.system } }];
    });
  }
  const room = () => { const e = ctx.coach.ship(shipNow()); return e?.hold > 0 ? e.hold : Infinity; };
  const isGear = (sum, here) => { const e = gear && seenLately(gear) && [...looked.values()].every((x) => x.at < gear.at) && ctx.m.catalog.byId.get(gear.id); return !!e && (e.buy ?? []).some((o) => near(sum, o.price) && (here.around || ctx.next.isAt(o, here))); };

  function bought(sum, here) {
    const goods = goodsAt(here, 'buy');
    if (!goods.length) return;
    const place = goods[0].from.place;
    const before = known({ way: 1, place });
    if (before.length && sum >= Math.min(...before.map((r) => feeOf(r.scu).least)) && sum <= feeOf(before.reduce((n, r) => n + r.scu, 0)).most) return; // what the loading costs is no cargo
    const own = before.find((r) => r.by === 'hand' && r.left > LITTLE * r.sum && sum <= r.left * (1 + NEARLY)); // they had ticked it before the money was told
    if (own) { own.left -= sum; ctx.trades.settle(own.trade, sum); return; }
    if (isGear(sum, here)) return;
    const seen = goods.filter((g) => g.looked);
    const fits = seen.filter((g) => g.read || (seen.length === 1 && sum >= LARGE)).flatMap((g) => { const scu = evenly(sum, g.price, { loads: g.read }); return scu && scu <= room() ? [{ ...g, scu }] : []; });
    if (fits.length === 1) {
      const [g] = fits;
      plus(none(), { id: g.id, scu: g.scu, cost: sum, shipId: shipNow(), from: g.from, at: now(), by: 'money' });
      logged(none(), { way: 'buy', id: g.id, scu: g.scu, sum, ...g.from, by: 'money' });
      lately({ id: g.id, scu: g.scu, sum, way: 1, by: 'money', place });
      return;
    }
    if (sum < LARGE) return;
    const may = likely(sum, goods, { room: room(), looked: (fits.length ? fits : seen).map((g) => g.id) });
    if (may.length) ask({ kind: 'bought', sum, from: goods[0].from, goods: may });
  }
  function soldNow(sum, here, isPay) {
    const mine = list().filter((x) => isAboard(x));
    const buys = goodsAt(here, 'sell').flatMap((g) => { const scu = mine.filter((x) => x.id === g.id).reduce((n, x) => n + x.scu, 0); return scu ? [{ ...g, scu }] : []; });
    const own = known({ way: -1 }).find((r) => r.by === 'hand' && r.left > LITTLE * r.sum && sum <= r.left * (1 + NEARLY));
    if (own && !isPay) { own.left -= sum; ctx.trades.settle(own.trade, sum); return; }
    if (!buys.length) return;
    const got = soldFor(sum, buys);
    if (!got) return;
    const { place } = buys[0].from;
    if (isPay || !got.sure) return ask({ kind: 'sold', sum, from: buys[0].from, goods: got.may }); // a job may have paid it, or it could be one or the other
    const worth = (g) => g.scu * buys.find((b) => b.id === g.id).price;
    const all = got.goods.reduce((n, g) => n + worth(g), 0);
    for (const g of got.goods) { logged(none(), { way: 'sell', ...g, sum: (sum * worth(g)) / all, ...buys[0].from, by: 'money' }, minus(none(), g)); lately({ ...g, sum, way: -1, by: 'money', place }); }
    const { selling, stripped } = ctx.settings.get();
    const left = got.goods.reduce((text, g) => takeOff({ selling: text, stash: [] }, { id: g.id, amount: g.scu, notes: [] }).selling, selling);
    const mined = stripped && got.goods.some((g) => stripped[g.id] > 0) ? Object.entries(stripped).flatMap(([id, scu]) => { const rest = Math.round((scu - got.goods.reduce((n, g) => n + (g.id === id ? g.scu : 0), 0)) * 100) / 100; return rest > 0 ? [[id, rest]] : []; }) : null;
    if (left !== selling || mined) ctx.api.setSettings({ ...(left !== selling && { selling: left }), ...(mined && { stripped: mined.length ? Object.fromEntries(mined) : null }) }); // and off the lists of "Sell what I have" and of what was mined or stripped
  }
  /** So much money is gone, below zero: has come in, and it had nothing to do with the run they follow. */
  function paid(sum) {
    if (!on()) return;
    const here = ctx.game.here();
    if (!here?.live || !here.system) return;
    if (sum > 0) bought(sum, here); else if (sum < 0) soldNow(-sum, here, Math.abs(now() - jobAt) < JOB);
  }

  // --- The run they follow ---
  /**
   * What ticks on a way or a run did: `lines` are { kind: 'buy' or 'sell', id, scu, sum, key, place }, and `is` whether they are ticked now or open again. `money`: the sum that did it, null for a tick by hand. Answers with what takes it back.
   * What the money had said already is not counted again.
   */
  function ticked(lines, is, money = null) {
    if (!on() || !lines.length) return null;
    const all = none();
    all.note = [];
    const joined = (x) => { all.plus.push(...x.plus); all.minus.push(...x.minus); all.note.push(...x.note ?? []); all.log.push(...x.log); };
    const total = lines.reduce((n, l) => n + l.sum, 0);
    const back = [];
    for (const l of lines) {
      const way = l.kind === 'buy' ? 1 : -1;
      const old = marks.get(l.key);
      if (!is) {
        if (old) { reverse(old); marks.delete(l.key); back.push([l.key, old]); } else if (way > 0) joined(minus(none(), l));
        continue;
      }
      const own = money !== null && (way > 0 || near(money, total)); // this payment alone was for it. Else the counter paid bit by bit, and some of that is off already
      const said = own ? 0 : known({ way, id: l.id }).filter((r) => r.by === 'money').reduce((n, r) => n + r.scu, 0);
      const scu = Math.max(0, l.scu - said);
      const sum = money === null ? l.sum : total > 0 ? (money * l.sum) / total : money;
      const d = way > 0 ? plus(none(), { id: l.id, scu, cost: scu ? (sum * scu) / l.scu : 0, shipId: shipNow(), from: l.place, at: now(), by: 'run' }) : minus(none(), { ...l, scu });
      const q = asked();
      const answers = money === null && q?.kind === (way > 0 ? 'bought' : 'sold') && near(q.sum, l.sum);
      if (answers) book.setHoldAsk(null);
      const line = logged(d, { way: l.kind, id: l.id, scu, sum: answers ? q.sum : money === null ? (l.sum * scu) / l.scu : sum, ...l.place, by: 'run', about: money === null && !answers }, d);
      d.note = [lately({ id: l.id, scu, sum, way, by: money === null ? 'hand' : 'run', place: l.place?.place ?? null, trade: line?.key ?? null, left: money === null && !said && !answers ? sum : 0 })]; // the money for a tick by hand may still come
      marks.set(l.key, d);
      back.push([l.key, null]);
      joined(d);
    }
    return () => {
      for (const [key, old] of back) if (old) { redo(old); marks.set(key, old); } else marks.delete(key);
      reverse(all);
    };
  }
  function redo(d) { ctx.trades.back(d.log); for (const x of d.plus) book.setHold(add(list(), x)); for (const x of d.minus) book.setHold(off(list(), x).list); recent.push(...(d.note ?? [])); }
  /** They put the amount of the run right after they had bought it. What they paid stays. */
  function corrected(id, was, is) {
    const x = on() && list().find((y) => y.id === id && isAboard(y));
    if (!x || !(is > 0) || was === is) return;
    const scu = Math.max(0, x.scu + is - was);
    ctx.trades.corrected(id, was, is);
    book.setHold(list().flatMap((y) => (y !== x ? [y] : scu ? [{ ...x, scu }] : [])));
  }
  /** Do all these goods lie in this very ship? */
  const holds = (shipId, ids) => !!shipId && ids.length > 0 && on() && ids.every((id) => list().some((x) => x.id === id && x.shipId === shipId));

  // --- Each frame ---
  /** True when there is something to ask. The game tells that they died, and not what became of the ship: only whoever died at its controls is asked. */
  function hear({ at, shipId, job, happened }) {
    if (job) jobAt = at;
    const dead = happened?.what === 'dead' ? happened.at : null;
    if (shipId) flew = { shipId, at };
    const lost = dead !== null && dead !== died && on() && flew && Math.abs(dead - flew.at) <= SEAT && list().some((x) => x.shipId === flew.shipId) ? flew.shipId : null;
    if (dead !== null) died = dead;
    return lost ? () => ask({ kind: 'gone', shipId: lost }) : null;
  }

  // --- For the other parts, see the notes on where things lie ---
  const changed = () => ctx.emit('book', null);
  const given = (x) => above(x) ?? 0;
  ctx.hold = {
    /** All of it: [{ id, name, scu, cost, shipId, from, at }]. */
    list: () => list().map(({ by, ...x }) => ({ ...x, name: calledSo(x.id) })),
    /** The goods in the ship they have now. */
    mine: () => ctx.hold.list().filter((x) => isAboard(x)),
    put({ id, scu, cost = null, from = null, by }) {
      if (!on() || !nameOf(id) || !given(scu)) return 0;
      book.once(() => plus(none(), { id, scu: given(scu), cost: Number.isFinite(cost) ? cost : null, shipId: shipNow(), from: from?.place ? { place: from.place, system: from.system ?? null } : null, at: now(), by: by ?? 'you' }));
      changed();
      return given(scu);
    },
    take({ id, scu }) {
      const took = on() ? weight(book.once(() => minus(none(), { id, scu: given(scu) }))) : 0;
      if (took) changed();
      return took;
    },
    paid, ticked, corrected, holds, hear,
    /** Another notebook is in use now, or what the game told was deleted. */
    forget() { looked.clear(); marks.clear(); recent = []; [gear, flew, last] = [null, null, null]; },
  };

  // --- For the pages ---
  const shipOf = (id) => { const e = id && ctx.m.catalog.byId.get(id); return e ? { id: e.id, name: e.name } : null; };
  const placeOf = (from) => from && { ...from, short: ctx.shop.short(from.place) };
  /** What is aboard, the ship they have now first, with the best place for all of it: `best` is what one stop pays, null where nobody buys it. `ask` is the open question. */
  function cargoAboard() {
    const id = shipNow();
    const rows = list().map((x) => { const e = ctx.m.catalog.byId.get(x.id); return { key: keyOf(x), id: x.id, name: calledSo(x.id), scu: x.scu, cost: x.cost, at: x.at, by: x.by, from: placeOf(x.from), ship: shipOf(x.shipId), mine: isAboard(x, id), illegal: !!e?.illegal }; })
      .sort((a, b) => b.mine - a.mine || b.at - a.at);
    const mine = rows.filter((r) => r.mine);
    const q = asked();
    const single = mine.length ? ctx.sellAll(mine.map((r) => ({ id: r.id, scu: r.scu })), { limit: 1 }).single : null;
    return {
      on: on(), ship: shipOf(id), rows, scu: mine.reduce((n, r) => n + r.scu, 0),
      best: single && single.pay > 0 ? { place: single.place, short: single.short, system: single.system, pay: single.pay, updatedAt: single.oldest, here: single.here } : null,
      ask: q && { kind: q.kind, sum: q.sum, at: q.at, from: placeOf(q.from), ship: shipOf(q.shipId), goods: q.goods.map((g) => ({ ...g, name: calledSo(g.id) })) },
    };
  }
  /** Each press in the window can be taken back once, and what the money did meanwhile stays. */
  function pressed(change) {
    const { holdAsk } = book.get();
    book.once(() => { const d = none(); change(d); last = { d, holdAsk }; });
    changed();
    return cargoAboard();
  }
  function undoCargo() {
    if (!last) return cargoAboard();
    const { d, holdAsk } = last;
    last = null;
    book.once(() => { reverse(d); if (holdAsk && !book.get().holdAsk) book.setHoldAsk(holdAsk); });
    changed();
    return cargoAboard();
  }
  const amountOf = (scu) => {
    const n = above(scu);
    if (!n) throw new Error('How much? Put in a number above 0.');
    if (n > TOP) throw new Error(`That is too much. Put in a number up to ${TOP.toLocaleString('en-US')}.`);
    return n;
  };
  /** Written down by hand, into the ship they have now. */
  function addCargo(what, scu) {
    const text = words(what) ?? '';
    const e = ctx.m.catalog.byId.get(text) ?? ctx.m.catalog.list.find((x) => x.kind === 'commodity' && norm(x.name) === norm(text));
    if (e?.kind !== 'commodity') throw new Error(text ? 'No cargo has that name. Pick one from the list.' : 'What is it? Put in a name first.');
    const n = amountOf(scu);
    return pressed((d) => plus(d, { id: e.id, scu: n, cost: null, shipId: shipNow(), from: null, at: now(), by: 'you' }));
  }
  /** The right amount for a line. What it cost stays as it is: they paid that. */
  function setCargo(key, scu) {
    const x = list().find((y) => keyOf(y) === key);
    if (!x) return cargoAboard();
    const n = amountOf(scu);
    return pressed((d) => { drop(d, x); plus(d, { ...x, scu: n }); });
  }
  function removeCargo(key) {
    const x = list().find((y) => keyOf(y) === key);
    return x ? pressed((d) => drop(d, x)) : cargoAboard();
  }
  /** The answer to the question: the id of the goods, true for "yes, all of it is gone", or null for "something else". */
  function setCargoAnswer(answer = null) {
    const q = asked();
    if (!q) return cargoAboard();
    return pressed((d) => {
      book.setHoldAsk(null);
      if (q.kind === 'gone' && answer === true) for (const x of list().filter((y) => y.shipId === q.shipId)) drop(d, x);
      const goods = q.kind === 'sold' && answer === true ? q.goods : q.goods.filter((g) => g.id === answer);
      if (q.kind === 'bought') for (const g of goods) { plus(d, { id: g.id, scu: g.scu, cost: q.sum, shipId: q.shipId, from: q.from, at: q.at, by: 'money' }); logged(d, { way: 'buy', ...g, sum: q.sum, ...q.from, at: q.at, by: 'money' }); }
      if (q.kind === 'sold') { const worth = goods.map((g) => ctx.trades.worth({ ...g, ...q.from })); const all = worth.reduce((n, x) => n + x, 0); goods.forEach((g, i) => { const was = d.minus.length; minus(d, { ...g, shipId: q.shipId }); logged(d, { way: 'sell', ...g, sum: goods.length > 1 ? (q.sum * worth[i]) / (all || 1) : q.sum, ...q.from, at: q.at, by: 'money' }, { minus: d.minus.slice(was) }); }); }
    });
  }
  return { api: { cargoAboard, addCargo, setCargo, removeCargo, undoCargo, setCargoAnswer }, hover: { lookedAt } };
};
