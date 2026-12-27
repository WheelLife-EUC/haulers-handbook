'use strict';
const { above } = require('../data/trade');
const { norm } = require('../data/text');
const { MOST: TOP } = require('../data/worth');
const { options, words } = require('./shape');

const LETTERS = 80;
const MOST = 500;

/** Where the player put things. Every city, station and ship keeps its own store, and the game is slow to tell what lies in which one. */
module.exports = (ctx) => {
  const all = () => ctx.book.get().stash;
  let known = { of: null };
  /** Finds a place by its name. Where two share it, only the name is sure. */
  function placesByName() {
    if (known.of !== ctx.m) known = { of: ctx.m, named: Map.groupBy(ctx.m.places, (p) => norm(p.name)) };
    const { named } = known;
    return (name) => { const [p, another] = named.get(norm(name)) ?? []; return another ? { name: p.name } : p ?? null; };
  }
  const entryNamed = (name) => ctx.m.catalog.list.find((e) => norm(e.name) === norm(name)) ?? null;

  /** The newest first. Names the helper knows lead to their pages. */
  function stash() {
    const placeNamed = placesByName();
    return all().toReversed().map((s) => {
      const e = ctx.m.catalog.byId.get(s.entryId) ?? null;
      const p = placeNamed(s.place);
      return { id: s.id, what: e?.name ?? s.what, entryId: e?.id ?? null, kind: e?.kind ?? null, place: p?.name ?? s.place, placeId: p?.id ?? null, system: p?.system ?? null, amount: s.amount, at: s.at, readAt: s.amount === s.readScu ? s.readAt : null, least: s.amount === s.readScu && !!s.least };
    }).sort((a, b) => b.at - a.at);
  }
  const changed = (list) => { ctx.book.setStash(list); ctx.emit('book', null); return stash(); };

  function told(text, ask) {
    const given = (words(text) ?? '').slice(0, LETTERS);
    if (!given) throw new Error(ask);
    return given;
  }
  const fits = (many) => { if (many > TOP) throw new Error(`That is too many. Put in a number up to ${TOP.toLocaleString('en-US')}.`); return many; };
  const asNumber = (x) => (['number', 'string'].includes(typeof x) && String(x).trim() ? Number(x) : NaN);
  /** More of the same in the same place goes onto the same line. */
  function put({ id, what, place, amount, entryId, at }) {
    const [name, where, many] = [told(what, 'What is it? Put in a name first.'), told(place, 'Where is it? Put in a place first.'), above(amount ?? 1)];
    if (Number.isFinite(asNumber(amount))) fits(asNumber(amount));
    if (!many) throw new Error('How many? Put in a number above 0.');
    const e = ctx.m.catalog.byId.get(entryId) ?? entryNamed(name);
    const same = all().find((s) => norm(s.place) === norm(where) && (e ? s.entryId === e.id : !s.entryId && norm(s.what) === norm(name)));
    if (!same && all().length >= MOST) throw new Error(`There are ${MOST} things on the list already. Take one off first.`);
    return changed([...all().filter((s) => s !== same), { id: same?.id ?? id, what: e?.name ?? name, entryId: e?.id ?? null, place: placesByName()(where)?.name ?? where, amount: fits(many + (same?.amount ?? 0)), at: same ? Math.max(same.at, at) : at }]);
  }
  const addStash = (what, place, amount = 1, entryId = null) => put({ what, place, amount, entryId, at: ctx.now() });
  /** Puts a line of stash() back that was just taken off, with its day: for "Undo". */
  function restoreStash(row) {
    const { id, at, ...line } = options(row);
    if (id && all().some((s) => s.id === id)) return stash();
    return put({ ...line, id: typeof id === 'string' ? id : undefined, at: at === null || (Number.isFinite(at) && at > 0 && at <= ctx.now()) ? at : ctx.now() });
  }
  /** None left takes it off the list. A field that somebody emptied says nothing yet. */
  function setStash(id, amount) {
    const many = asNumber(amount);
    if (!Number.isFinite(many)) return stash();
    fits(many);
    return changed(all().flatMap((s) => (s.id !== id ? [s] : many > 0 ? [{ ...s, amount: many, ...(s.readAt && { own: true }) }] : [])));
  }
  const removeStash = (id) => setStash(id, 0);

  return { api: { stash, addStash, restoreStash, setStash, removeStash } };
};
