'use strict';
// What the Freight Manager showed, written into "Where I left things": what lies in the store of the place where the game says the player is, and what went from there into their ship or came out of it.
const { createFreight } = require('../hover/freight');
const { fold, nearest } = require('../hover/pages');
const { norm } = require('../data/text');
const { keyOf } = require('../data/travel');
const { taskOf } = require('../data/first');

const MOST = 500; // things on the list, as in stash.js
const PLACES = 60; // stores of which the last reading is kept
const LINES = 5; // on one card
const HANDS_OVER = /^(?:Deliver|Drop|Bring|Return|Hand)/i; // as in next.js
const round = (n) => Math.round(n * 1000) / 1000;
const num = (n) => n.toLocaleString('en-US');

module.exports = (ctx) => {
  const { book } = ctx;
  let made = null;
  function screen() {
    const { catalog } = ctx.m;
    if (made?.of !== catalog) made = { of: catalog, ...createFreight({ goods: catalog.list.filter((e) => e.kind === 'commodity'), others: catalog.list.filter((e) => e.kind !== 'commodity').map((e) => e.name) }) };
    return made;
  }
  const nameOf = (id) => ctx.m.catalog.byId.get(id)?.name ?? id;
  const flat = (name) => norm(name).replaceAll(' ', '');

  /** Whose store it is: only the game itself can tell. Null without its word, out in the open, and where another place has the same name, since the list goes by names. */
  function storePlace() {
    const here = ctx.game?.here();
    if (!here?.live || !here.at || here.around || !here.system) return null;
    const p = ctx.shop.place({ place: here.at, system: here.system });
    if (!p || p.system !== here.system || ctx.m.places.some((x) => x !== p && norm(x.name) === norm(p.name))) return null;
    const names = new Set([p.name, ctx.shop.short(here.at), here.name].map(flat));
    return { name: p.name, short: ctx.shop.short(here.at), system: p.system, key: `${p.system}|${p.name}`, is: (place) => names.has(flat(place)) };
  }

  /** A `sure` list says what is there and what is not. Any other one only that there is at least so much. */
  function write({ sure, goods, left }, at) {
    const now = ctx.now();
    const { stash, stores } = book.get();
    const before = stores[at.key]?.all ?? null; // what the last sure reading showed here
    const isOf = (id) => (s) => at.is(s.place) && (s.entryId ? s.entryId === id : norm(s.what) === norm(nameOf(id)));
    const there = new Map(goods.map((g) => [g.id, g.scu]));
    const mine = stash.filter((s) => at.is(s.place));
    if (sure) for (const id of new Set([...Object.keys(before ?? {}), ...mine.filter((s) => s.readAt).map((s) => s.entryId)])) if (id && !there.has(id) && !left.includes(id)) there.set(id, 0); // what only the player wrote down stays: no reading has seen it here
    const bought = (id) => (ctx.hold?.mine() ?? []).filter((x) => x.id === id && x.from?.system === at.system && at.is(x.from.place)).reduce((n, x) => n + x.scu, 0);
    let list = stash;
    const [lines, moves] = [[], []];
    for (const [id, scu] of there) {
      const own = list.filter(isOf(id));
      const noted = own.length ? round(own.reduce((n, s) => n + s.amount, 0)) : 0;
      if (sure && before && !left.includes(id)) {
        const was = before[id] ?? 0;
        const told = own.some((s) => s.least) ? was : noted; // what the player, or a run they follow, has taken off the list since then is gone already
        moves.push([id, round(scu > Math.max(was, told) ? scu - Math.max(was, told) : Math.min(0, scu - Math.min(was, told)))]);
      }
      // The money counts what is bought as aboard. Found in the store of the same place at its first reading, it is still there.
      if (sure && !before && !left.includes(id)) moves.push([id, round(Math.min(bought(id), Math.max(0, scu - noted)))]);
      if (!sure && scu <= noted) continue;
      if (scu === 0 && !own.length) continue;
      if (!own.length && list.length >= MOST) continue;
      if (scu !== noted) lines.push(scu ? `${sure ? '' : 'At least '}${num(scu)} SCU ${nameOf(id)}${sure && noted ? `, was ${num(noted)}` : ''}` : `No more ${nameOf(id)}, was ${num(noted)} SCU`);
      const [first] = own;
      const line = { ...(first && { id: first.id }), what: nameOf(id), entryId: id, place: at.name, amount: scu, at: now, readAt: now, readScu: scu, ...(!sure && { least: true }), ...(first && (first.own || !first.readAt) && { own: true }) };
      list = [...list.filter((s) => !own.includes(s)), ...(scu ? [line] : [])];
    }
    if (list !== stash) book.setStash(list);
    if (sure) {
      const others = Object.entries(stores).filter(([key]) => key !== at.key).sort(([, a], [, b]) => b.at - a.at).slice(0, PLACES - 1);
      book.setStores(Object.fromEntries([...others, [at.key, { at: now, all: Object.fromEntries(goods.filter((g) => !left.includes(g.id)).map((g) => [g.id, g.scu])) }]]));
    }
    return { lines, moves: moves.filter(([, scu]) => scu) };
  }
  /** What left the store is taken to be in their ship, and what came into it is no longer there. The hold is another part of the helper. */
  function move([id, scu], { name: place, system }) {
    if (scu < 0) return ctx.hold?.put({ id, scu: -scu, by: 'freight', from: { place, system } }) > 0 ? `${num(-scu)} SCU ${nameOf(id)} now counts as in your ship` : null;
    const off = ctx.hold?.take({ id, scu, by: 'freight' });
    return off > 0 ? `${num(off)} SCU ${nameOf(id)} no longer counts as in your ship` : null;
  }

  /** The elevator doesn't take the goods of a job. Where they belong is said only when the job the game tracks is about these goods and names a place that the lists know. */
  function refusal(ids, at) {
    const todo = taskOf(ctx.api.game().now?.job?.step, ctx.m.spell);
    if (!todo || !HANDS_OVER.test(todo.verb)) return null;
    const id = nearest(todo.what, ids.map((x) => ({ id: x, key: fold(nameOf(x)) })))?.id;
    const to = id && ctx.shop.place({ place: todo.place });
    const bare = (text) => keyOf(text).replaceAll(' ', '');
    if (!to || bare(todo.place).length < 4 || !bare(to.name).startsWith(bare(todo.place)) || at.is(to.name)) return null; // in the same place it can be the next elevator
    return { ok: true, title: `Not the drop-off for ${nameOf(id)}`, lines: [`The job you track wants it at ${ctx.shop.short(to.name)}, not here in ${at.short}.`], unsure: [] };
  }

  /** `found` is what read() of hover/freight.js gives. The answer has no lines when nothing is new. */
  function takeStore({ store, refused }) {
    const at = storePlace();
    if (at && refused?.length) return refusal(refused, at);
    if (!at || !store) return null;
    const lines = book.once(() => { const got = write(store, at); const fetched = ctx.orders?.arrived(got.moves, at); return [...got.lines, ...(fetched ? [`That is your refinery order, so ${fetched > 1 ? 'the timers are' : 'its timer is'} gone`] : []), ...got.moves.sort((a, b) => b[1] - a[1]).map((m) => move(m, at)).filter(Boolean)]; });
    ctx.emit('book', null);
    const more = lines.length - LINES;
    return { ok: true, title: `In storage at ${at.short}`, lines: more > 1 ? [...lines.slice(0, LINES), `and ${more} more`] : lines, unsure: [] };
  }

  return { api: {}, hover: { storeSigns: (lines) => screen().signs(lines), seeStore: (seen) => screen().read(seen), takeStore, storeKnown: () => !!storePlace() } };
};
