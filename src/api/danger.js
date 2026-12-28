'use strict';
// The places the player marked because they were attacked there, and what the runs, loops and rounds make of them. See data/danger.js.
const { randomUUID } = require('node:crypto');
const { FADES, KEEP, HOW, read, until, warns, said } = require('../data/danger');
const { norm } = require('../data/text');

module.exports = (ctx) => {
  const { book, now } = ctx;
  const list = () => book.get().danger;
  const save = (all) => { book.setDanger(all.sort((a, b) => b.at - a.at).slice(0, KEEP)); ctx.emit('book', null); };
  const live = () => list().filter((x) => warns(x, now()));
  const placeOf = (o) => (o?.place ? ctx.shop.place(o) : null);
  /** Is it the same place, however it is written? */
  function same(note, o, id) {
    if (note.placeId && id) return note.placeId === id;
    return (!note.system || !o.system || note.system === o.system) && norm(String(o.place).split(', ')[0]) === norm(note.place.split(', ')[0]);
  }
  /** The newest note that still warns of this place, or null. */
  function at(o) {
    const notes = o?.place ? live() : [];
    if (!notes.length) return null;
    const id = placeOf(o)?.id ?? null;
    return notes.find((x) => same(x, o, id)) ?? null;
  }
  const avoid = () => ctx.settings.get().avoidMarked === true;
  const shortOf = (x) => ctx.shop.short(x.place);
  const dressed = (x) => ({ ...x, short: shortOf(x), until: until(x), warns: warns(x, now()), said: said(x, now()), saidAt: said(x, now(), shortOf(x)) });
  ctx.danger = {
    at, avoid,
    /** May this stop stand in a list, and in "start the best one"? Only the switch takes one out. */
    fine: (o) => !avoid() || !at(o),
    /** The warnings for these stops, one for each marked place among them. */
    of: (stops) => [...new Map(stops.map((o) => at(o)).filter(Boolean).map((x) => [x.placeId ?? x.place, { kind: 'marked', id: x.id, words: said(x, now(), shortOf(x)), own: x.words || null }])).values()],
    /** One line for the card over the game when the next stop is a marked place. */
    warn(f) { const stop = f?.step && (f.stops ?? f.way?.stops)?.[f.step.stop]; const x = stop && f.kind !== 'path' ? at(stop) : null; return x ? `Careful: ${said(x, now(), shortOf(x)).replace(/^Y/, 'y')}${x.words ? ` (${x.words})` : ''}.` : null; },
    /** So many places warn now. */
    count: () => new Set(live().map((x) => x.placeId ?? x.place)).size,
  };

  /** All notes, the newest first. `avoid`: they are left out of lists. */
  const dangers = () => ({ rows: list().map(dressed), avoid: avoid(), days: FADES, how: Object.keys(HOW) });
  /** The one that warns of this place, for its page. */
  const dangerAt = (o) => { const x = at(o); return x && dressed(x); };
  function addDanger(x) {
    const known = placeOf(x);
    const note = read({ id: randomUUID().slice(0, 8), at: now(), ...x, system: x?.system ?? known?.system ?? null, placeId: x?.placeId ?? known?.id ?? null }, now());
    if (!note) throw new Error('Which place was it?');
    save([note, ...list()]);
    return dressed(note);
  }
  function setDanger(id, { keep }) { save(list().map((x) => (x.id === id ? { ...x, keep: keep === true } : x))); }
  function dropDanger(id) { const line = list().find((x) => x.id === id) ?? null; if (line) save(list().filter((x) => x !== line)); return line; }
  function backDanger(x) { const line = read(x, now()); if (line && !list().some((o) => o.id === line.id)) save([...list(), line]); }

  return { api: { dangers, dangerAt, addDanger, setDanger, dropDanger, backDanger }, hover: {} };
};
