'use strict';
const { amount } = require('../data/worth');
const { options, words } = require('./shape');

const MINUTE = 60000;
const DAYS = 30; // so long a dealer rents out a ship. No order at a refinery takes longer
const LETTERS = 80;
const MOST = 30;
const CARD = 12000; // the card over the game stays this long (hover/panel.js). One that comes sooner covers it

/** Things that are ready after a while: an order at a refinery, a claimed ship, a job that comes up again. The game says nothing about them. */
module.exports = (ctx) => {
  const all = () => ctx.book.get().timers;
  const over = (t) => t.until <= ctx.now();
  /** The next one first. */
  const timers = () => all().map((t) => ({ id: t.id, text: t.text, until: t.until, left: Math.max(0, t.until - ctx.now()), over: over(t), ...(t.load && { load: { ...t.load } }) })).sort((a, b) => a.until - b.until);
  /** No page is told about it: whatever shows the timers looks every second, and drawing the page again would take away what somebody types there. */
  const changed = (list) => { ctx.book.setTimers(list); return timers(); };

  /** What an order at a refinery is about, { id, scu }, and in `more` what else comes out of it, so that whoever takes the timer away knows what is done with it. */
  const goodOf = (x) => { const { id, scu } = options(x); return typeof id === 'string' && id && amount(scu) ? [{ id, scu: amount(scu) }] : []; };
  const loadOf = (x) => { const [first] = goodOf(x); const more = first && Array.isArray(x.more) ? x.more.slice(0, MOST).flatMap(goodOf) : []; return first ? { load: { ...first, ...(more.length && { more }) } } : {}; };
  /** With `restart` a timer of the same name starts over. Without, there can be two orders with one name. */
  function addTimer(text, minutes, restart = false, load = null) {
    const time = Number(minutes);
    if (!(time > 0)) throw new Error('How long does it take? Put in hours or minutes first.');
    if (time > DAYS * 1440) throw new Error(`A timer can run for ${DAYS} days at most.`);
    const name = words(text)?.slice(0, LETTERS);
    if (name === undefined) return timers();
    return add({ text: name, until: ctx.now() + time * MINUTE, ...loadOf(load) }, all().filter((t) => !restart || t.text !== name));
  }
  /** Puts a timer back that was just taken away, a row of timers(). One whose time is up has been called out already. */
  function restoreTimer(row) {
    const { id, text, until, load } = options(row);
    const left = until - ctx.now();
    if (typeof until !== 'number' || !(until > 0 && left <= DAYS * 1440 * MINUTE) || all().some((t) => t.id === id)) return timers();
    return add({ ...(typeof id === 'string' && id && { id }), text: words(text)?.slice(0, LETTERS) ?? '', until, told: left <= 0, ...loadOf(load) }, all(), () => ctx.refined?.timerBack(id));
  }
  function add(timer, kept, then = () => {}) {
    while (kept.length >= MOST) {
      const [oldest] = kept.filter((t) => over(t) && t.told).sort((a, b) => a.until - b.until);
      if (!oldest) break;
      kept.splice(kept.indexOf(oldest), 1);
    }
    if (kept.length >= MOST) throw new Error(`There are ${MOST} timers already. Remove one first.`);
    const list = changed([...kept, timer]);
    then();
    return list;
  }
  function removeTimer(id) {
    const t = all().find((x) => x.id === id);
    if (t) ctx.refined?.timerGone(t);
    return changed(all().filter((x) => x.id !== id));
  }

  let card = [];
  /**
   * The ones that have run out and were not called out yet, also if the helper was closed at the time. Those of a moment ago come along, because this card covers theirs.
   * With them goes what else there is to call out: each of `notes` is a text that says it all, so it has no `until`.
   */
  function ring(notes = []) {
    const now = ctx.now();
    const due = all().filter((t) => over(t) && !t.told).sort((a, b) => a.until - b.until);
    if (!due.length && !notes.length) return [];
    if (due.length) try { changed(all().map((t) => (due.includes(t) ? { ...t, told: true } : t))); } catch { /* the disk is full. They have to hear of it all the same */ }
    const fresh = [...due.map(({ text, until }) => ({ text, until, late: now - until > MINUTE })), ...notes.map((text) => ({ text, until: null, late: false }))];
    card = [...fresh.map((t) => ({ ...t, at: now })), ...card.filter((t) => now - t.at < CARD)];
    return card.map(({ text, until, late }) => ({ text, until, late }));
  }

  return { api: { timers, addTimer, restoreTimer, removeTimer }, hover: { ring } };
};
module.exports.DAYS = DAYS;
