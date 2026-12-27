'use strict';
// What a session of play brought: how long it was, what came in and by what work, and what was spent. Only what the game told and what the player followed goes in. What can't be put to any work is "other".

const MIN = 60000;
const HOUR = 60 * MIN;
const BREAK = 10 * MIN; // whoever is back sooner, after a crash or a cut in the line, plays the same session. The money log has the same
const STEP = 2 * MIN; // no two frames of a game that runs are further apart, so what is longer was no play
const ENOUGH = 10 * MIN; // work that ran shorter says nothing about an hour of it: that was one lucky minute
const SHORT = 5 * MIN; // a shorter session in which no money moved is not worth a word
const KEEP = 30; // sessions
const MOST = 20; // kinds of work in one of them
const LATELY = 2 * 24 * HOUR; // so long the time put into work that has not paid yet counts for the session that pays
const WHOLE = 0.9; // of what the cargo should bring: then it is all sold, for a price a little lower
const OTHER = 'other';
const RUNS = { key: 'run', work: 'Trade runs' };

// --- The work, in words ---
const KINDS = { Hauling: 'Hauling', Delivery: 'Deliveries', Mining: 'Mining', Salvage: 'Salvage', 'Bounty Hunter': 'Bounties', Mercenary: 'Mercenary jobs', Investigation: 'Investigations', Refueling: 'Refueling', Maintenance: 'Maintenance', Wikelo: 'Trades' };
/** "Hauling for Covalex": what kind of job it was and for whom, as far as that is known. */
function workOf(kind, from) {
  const what = KINDS[kind] ?? 'Jobs';
  return { key: `job|${kind ?? ''}|${from ?? ''}`, work: !from ? what : /^notice board/i.test(from) ? `${what} from the ${from[0].toLowerCase()}${from.slice(1)}` : `${what} for ${/\b(?:Guild|Club)$/.test(from) && !/^The /.test(from) ? 'the ' : ''}${from}` };
}

// --- One session ---
/** Is this still the session that was heard last at `ended`? A clock that is put back starts a new one. */
const goesOn = (s, at) => at - s.ended < BREAK && at >= s.ended - MIN;
/** `old`: the one before. The time for work that has not paid yet goes along, and so does what was bought for the run they still follow. */
function begin(at, money, old = null, run = null) {
  const near = old && at - old.ended < LATELY && at >= old.ended;
  return { began: at, ended: at, played: 0, money, spent: 0, cargo: (old?.cargo ?? []).filter((c) => c.trade === run).map((c) => ({ ...c })), acts: near ? old.acts.filter((a) => a.idle > 0).map(({ key, work, idle }) => ({ key, work, got: 0, paid: 0, played: 0, before: idle, idle })) : [] };
}
function actOf(s, { key, work }) {
  const old = s.acts.find((a) => a.key === key);
  if (old) return old;
  if (s.acts.length >= MOST) { const [least] = s.acts.filter((a) => !a.paid).sort((a, b) => a.played - b.played); if (!least) return key === OTHER ? s.acts[0] : actOf(s, { key: OTHER, work: OTHER }); s.acts.splice(s.acts.indexOf(least), 1); }
  s.acts.push({ key, work, got: 0, paid: 0, played: 0, before: 0, idle: 0 }); // before: time put into it in the session before. idle: time since it paid last
  return s.acts.at(-1);
}
/** Time goes by. `works` is all they are at: whoever tracks a job on a trade run is at both, so neither looks better than it was. */
function pass(s, at, works) {
  const step = at - s.ended;
  s.ended = at;
  if (!(step > 0 && step <= STEP)) return;
  s.played += step;
  for (const w of works) { const a = actOf(s, w); if (a.key !== OTHER) { a.played += step; a.idle += step; } }
}
function pay(s, work, sum) { const a = actOf(s, work ?? { key: OTHER, work: OTHER }); a.got += sum; a.paid++; a.idle = 0; return a; }
/** What was counted for one work was the pay for another one. */
function move(s, from, to, sum) { if (from.key === to.key) return; from.got -= sum; from.paid--; pay(s, to, sum); }

// --- Cargo: what it cost is no loss until it is sold ---
function buy(s, run, sum) { const c = s.cargo.find((x) => x.trade === run); if (c) { c.cost += sum; c.left += sum; } else s.cargo.push({ trade: run, cost: sum, left: sum }); }
/** `whole`: what all of it should bring. Of what it cost as much goes off as was sold of it. False when nobody knows what it cost. */
function sell(s, run, sum, whole) {
  const c = s.cargo.find((x) => x.trade === run);
  if (!c) return false;
  const share = sum / whole;
  let used = share >= WHOLE ? c.left : Math.min(c.left, Math.round(c.cost * share));
  if (c.left - used <= (1 - WHOLE) * c.cost) used = c.left;
  c.left -= used;
  if (c.left) c.sold = true; else s.cargo.splice(s.cargo.indexOf(c), 1);
  pay(s, RUNS, sum - used);
  return true;
}
/** A run whose last step is ticked is over, so nothing of it lies in the hold: it brought less than the reports said. If no sale of it was heard, nobody knows what it brought, and what it cost was just spent. */
function settle(s, run) {
  const c = s.cargo.find((x) => x.trade === run);
  if (!c) return;
  if (c.sold) actOf(s, RUNS).got -= c.left; else s.spent += c.left;
  s.cargo.splice(s.cargo.indexOf(c), 1);
}

// --- What is said of it ---
/** An hour of it, rounded so that nobody takes it for exact. Null when it ran too short, or brought nothing. */
function perHour({ got, paid, played, before }) {
  const time = played + before;
  if (!paid || got <= 0 || time < ENOUGH) return null;
  const sum = (got / time) * HOUR;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(sum)) - 1);
  return Math.round(sum / step) * step;
}
const isWorth = (s) => s.played >= SHORT || s.spent > 0 || s.acts.some((a) => a.paid);
/** For the pages. `best` is the work that paid most for an hour, and `of` how many could be compared: with only one of them there is no best. */
function sumUp(s) {
  const acts = s.acts.filter((a) => a.paid || a.played >= ENOUGH).map((a) => ({ key: a.key, work: a.work, got: a.got, played: a.played, before: a.before, perHour: a.key === OTHER ? null : perHour(a) })).sort((a, b) => (a.key === OTHER) - (b.key === OTHER) || b.got - a.got || b.played - a.played);
  const rated = acts.filter((a) => a.perHour).sort((a, b) => b.perHour - a.perHour);
  return { began: s.began, ended: s.ended, played: s.played, earned: s.acts.reduce((n, a) => n + a.got, 0), spent: s.spent, cargo: s.cargo.reduce((n, c) => n + c.left, 0), acts, best: rated[0] ? { work: rated[0].work, perHour: rated[0].perHour, of: rated.length } : null };
}

/** One that was saved, put right, or null when it makes no sense. It is no longer than it has to be. `now` as for everything else that is read. */
function read(x, now = Infinity) {
  const is = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const sum = (v) => Number.isFinite(v) && v >= 0;
  const text = (v) => typeof v === 'string' && v !== '';
  if (!is(x) || !(x.began > 0) || !(x.ended >= x.began) || !(x.ended <= Math.min(8.64e15, now + 24 * HOUR)) || ![x.played, x.money, x.spent].every(sum) || !Array.isArray(x.acts) || !Array.isArray(x.cargo)) return null;
  const acts = x.acts.filter((a) => is(a) && text(a.key) && text(a.work) && Number.isFinite(a.got) && [a.paid, a.played, a.before, a.idle].every(sum)).slice(0, MOST);
  const cargo = x.cargo.filter((c) => is(c) && text(c.trade) && sum(c.cost) && sum(c.left)).slice(-MOST);
  return acts.length === x.acts.length && cargo.length === x.cargo.length ? x : { ...x, acts, cargo };
}

module.exports = { KEEP, BREAK, OTHER, RUNS, workOf, goesOn, begin, pass, pay, move, buy, sell, settle, sumUp, isWorth, read };
