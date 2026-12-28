'use strict';
// The session of play that runs, and those before it. game.js says what it hears, and what is known of each session stands in the notebook.
const { kindOf, earnings, titleFor } = require('../data/missions');
const { goesOn, begin, pass, pay, move, buy, sell, settle, sumUp, isWorth, workOf, RUNS } = require('../data/sessions');
const { DAY } = require('./shape');

const MIN = 60000;
const NEAR = MIN; // so close to its end a job pays. The amount is told a few seconds late
const GONE = 2000; // a job that is only missing in some frames goes on
const SAVES = 5 * MIN; // without a word about money the time is written down this often
const AFAR = 3; // times more or less than a job is known to pay: that was something else
const SHOWN = 3 * DAY; // so long Home has the last one

module.exports = (ctx) => {
  const { book, now } = ctx;
  let s = null; // the one that runs
  let known = false; // does the notebook have it
  let hush = false; // the player has deleted it. The next one begins with the next amount
  let still = false; // was the frame before this one from the universe, too
  let fresh = true; // an amount that is still on its way looks like 0
  let savedAt = -Infinity;
  let job = null; // the tracked one: { sign, done, endsAt, work, pay, is: what finished.js has to know of it, gone }
  let over = null; // the one that ended last and has not paid: { work, pay, is, at }
  let open = null; // the amount that came last while a job was tracked: { act, sum, at, job }

  function start(money, at) {
    const last = book.get().sessions.at(-1);
    s = last && goesOn(last, at) ? structuredClone(last) : begin(at, money, last, runNow());
    [known, fresh, still, over, open] = [s.began === last?.began, true, false, null, null];
    delete s.away; // they play on, so what they have put away is not the end of it
  }
  const deleted = () => known && !book.get().sessions.some((x) => x.began === s.began);

  // --- What they are at ---
  /** The run in hand, by its name and when it was begun, or null. */
  function runNow() { const { follow: f, way } = book.get(); return f?.kind === 'run' ? `${f.id}|${way?.since ?? ''}` : null; }
  /** What they follow, as work. Nobody knows whether they are still at it after a day in which nothing was done for it, and the helper asks them then. */
  function followed() {
    const { follow: f } = book.get();
    if (!f || Math.abs(now() - (f.since ?? 0)) >= DAY) return null;
    if (f.kind === 'run') return RUNS;
    if (f.kind === 'dig') return ctx.digs.what(f.id) === 'salvage' ? { key: 'dig|salvage', work: 'Salvage loops' } : { key: 'dig|mining', work: 'Mining loops' };
    const { id = null } = (f.kind === 'earn' ? f : f.kind === 'way' && f.before?.kind === 'earn' && f.before) || {}; // on the way to the shop for what they have mined
    const way = id && ctx.coach.way(id);
    return way ? { key: `earn|${way.id}`, work: way.name } : null;
  }
  const nameOf = ({ run, since }) => `${run}|${since ?? ''}`;
  function finish(soon) { const done = ctx.next.done(soon); if (done && nameOf(done) !== runNow()) settle(s, nameOf(done)); }
  const isPay = (sum, { pay: is }) => !is || (sum >= is / AFAR && sum <= is * AFAR);
  function ends(at) {
    if (open && open.job === job && at - open.at <= NEAR && isPay(open.sum, job)) { move(s, open.act, job.work, open.sum); ctx.finished.paid(job.is, open.sum); over = null; } else over = { work: job.work, pay: job.pay, is: job.is, at };
    [job, open] = [null, null];
  }
  /** `find` gives the job of the helper's own data. */
  function track(j, find, at) {
    if (!j) { if (job && at - (job.gone ??= at) >= GONE) ends(job.gone); return; }
    const sign = JSON.stringify([j.id, j.title, j.from]);
    if (job && (job.sign !== sign || j.done < job.done || (j.endsAt && job.endsAt && j.endsAt > job.endsAt + MIN))) ends(job.gone ?? at); // the same job once more is another one
    if (!job) { const m = find(); const { pay, about, rough } = m ? earnings(m) : { pay: null }; job = { sign, pay, is: { id: m?.uuid ?? null, title: m ? titleFor(m) : null, pay, sure: !about && !rough }, work: workOf(m && kindOf(m), m?.faction ?? m?.giver ?? (j.from || null)) }; }
    Object.assign(job, { done: j.done, endsAt: j.endsAt, gone: null });
  }

  /** Each frame from the universe. True when it is time to write it down. */
  function hear({ at, money, job: j, find }) {
    if (s && (deleted() || !goesOn(s, at))) { hush = deleted(); [s, job] = [null, null]; }
    if (!s) { if (money === null || hush) return false; start(money, at); }
    track(j, find, at);
    if (!still) s.ended = at; // while the line was cut nobody knows what they did
    still = true;
    pass(s, at, [job && !job.gone && job.work, followed()].filter(Boolean));
    if (s.cargo.length) finish(false);
    return Math.abs(at - savedAt) >= SAVES;
  }
  /** An amount that is written down. Whoever calls this saves it. */
  function paid(money, at) {
    if (!s) { hush = false; start(money, at); }
    if (!money && fresh) return keep();
    const late = fresh && s.money === 0 && !s.spent && !s.acts.some((a) => a.paid); // what comes after a 0 was not earned
    const sum = late ? 0 : money - s.money;
    [s.money, fresh] = [money, false];
    const deal = sum ? ctx.next.deal(sum) : null;
    const run = deal && nameOf(deal);
    if (sum < 0) { if (deal) buy(s, run, -sum); else s.spent -= sum; }
    if (sum > 0) {
      if (deal?.cost && deal.since < s.began && !s.cargo.some((c) => c.trade === run)) buy(s, run, deal.cost); // bought while nobody listened: as the reports have it
      if (deal && sell(s, run, sum, deal.whole)) { /* done */ } else if (over && at - over.at <= NEAR && isPay(sum, over)) { pay(s, over.work, sum); ctx.finished.paid(over.is, sum); over = null; } else {
        const work = followed();
        const act = pay(s, work === RUNS ? null : work, sum); // what a run brings is known by its sales
        open = job && { act, sum, at, job };
      }
    }
    keep();
  }
  function keep() {
    if (!s || deleted()) return;
    savedAt = now();
    book.setSession(structuredClone(s));
    known = true;
  }
  /** They have left the universe, or the line is cut. That is no end of a job. True when it has to be written down. */
  function leave() { const was = still && !!s; if (was && s.cargo.length) finish(true); [still, hush, fresh, job, over, open] = [false, false, true, null, null, null]; return was; }

  // --- For the pages ---
  const live = () => !!ctx.game?.live();
  /** The last sessions, the newest first, without the one that runs. `last` is for Home until it is put away or three days have gone, and not while they play. A cut of a few seconds is no end, so it waits until `soon`. */
  function sessions() {
    const at = now();
    const rows = book.get().sessions.filter((x) => isWorth(x) && !(live() && s?.began === x.began)).reverse();
    const [x = null] = live() ? [] : rows;
    const ago = x && Math.abs(at - x.ended);
    return { last: x && !x.away && ago >= MIN && ago < SHOWN ? sumUp(x) : null, rows: rows.map(sumUp), soon: x && ago < MIN ? x.ended + MIN : null };
  }
  function setSessionAway(began, on = true) {
    const x = book.get().sessions.find((y) => y.began === began);
    if (x) { const { away, ...rest } = x; book.setSession(on ? { ...rest, away: true } : rest); ctx.emit('book', null); }
    return sessions();
  }

  ctx.sessions = { hear, paid, keep, leave };
  return { api: { sessions, setSessionAway }, hover: {} };
};
