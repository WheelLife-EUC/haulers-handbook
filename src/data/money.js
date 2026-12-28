'use strict';
// Every kind of work side by side: what it brings in the time there is, and what the player's own rounds say about it. Nothing here knows a price or a place, api/money.js brings the rows.
// A row: { kind, hour: { low, high } or null, minutes (a round), start (minutes to where it begins, null when nobody knows), rent: { price } or null, can: 'yes' | 'ask' | 'no', once, most (rounds until a shop runs out), sure, works: the names of this work in the sessions }

const MIN = 60000;
const HOUR = 60 * MIN;
const ENOUGH = 30 * MIN; // of play: below that their own rate is one lucky or unlucky round
const TIMES = [30, 60, 120, 240]; // the last one stands for all evening
const nice = (sum) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(sum)) - 2); return Math.round(sum / step) * step; }; // three figures: nobody should take it for exact

const GAP = 5; // minutes to pick the next job and get under way. An estimate
/**
 * An evening of jobs: one after the other, each of them once, as nobody knows how soon the same one is offered again. The first is the one that brings the most an hour. What an hour brings is what all of them bring in the time they take.
 * Null when not one of them fits.
 */
function chain(jobs, minutes) {
  let [left, total, high, used] = [minutes, 0, 0, 0];
  const took = [];
  for (const j of jobs.toSorted((a, b) => b.hour.low / (1 + GAP / b.minutes) - a.hour.low / (1 + GAP / a.minutes))) {
    const time = (took.length ? 0 : j.start ?? 0) + j.minutes + GAP;
    if (time > left + GAP) continue; // after the last one nobody looks for another
    left -= time; used += time; took.push(j);
    total += (j.hour.low * j.minutes) / 60; high += (j.hour.high * j.minutes) / 60;
  }
  if (!took.length) return null;
  const an = (sum) => (sum * 60) / used;
  return { ...took[0], hour: { low: an(total), high: an(high) }, rounds: took.length, total: Math.round(total), chain: took.length, used: used - GAP, once: took.length === 1 && took[0].once, sure: took.every((j) => j.sure === 'own') ? 'own' : 'guess' };
}

/** What it brings in so many minutes: whole rounds only, after the flight to where it begins, with the least it may pay and without the rent of the day. Null when not one round fits. */
function inTime(r, minutes) {
  if (!r.hour || !(r.minutes > 0)) return null;
  const fit = Math.floor((minutes - (r.start ?? 0)) / r.minutes);
  const rounds = Math.min(fit, r.once ? 1 : r.most ?? fit);
  return rounds < 1 ? null : { rounds, total: Math.round((r.hour.low * rounds * r.minutes) / 60 - (r.rent?.price ?? 0)) };
}
/**
 * One row for each kind of work, the best of its kind for that time, the most money first: { rows, top, long }. `all` also shows what they can't do now, where that would bring more than what they can.
 * `top` is the first one they can surely do. `long` is the best of each kind for which there is not enough time.
 */
function sideBySide(list, { minutes, all = false } = {}) {
  const known = list.filter((r) => r.hour && r.minutes > 0);
  const timed = known.flatMap((r) => { const t = inTime(r, minutes); return t && t.total > 0 ? [{ ...r, ...t }] : []; });
  const most = (a, b) => b.total - a.total || (b.reckoned ?? b.hour).low - (a.reckoned ?? a.hour).low || a.minutes - b.minutes;
  const rows = [...Map.groupBy(timed, (r) => r.kind)].flatMap(([kind, same]) => {
    const [can] = kind === 'job' ? [chain(same.filter((r) => r.can === 'yes'), minutes) ?? chain(same.filter((r) => r.can === 'ask'), minutes)] : same.filter((r) => r.can !== 'no').sort((a, b) => (a.can === 'ask') - (b.can === 'ask') || most(a, b));
    const [not] = all ? same.filter((r) => r.can === 'no').sort(most) : [];
    return [can, not && (!can || not.total > can.total) && not].filter(Boolean);
  }).sort(most);
  const there = new Set(timed.map((r) => r.kind));
  const long = [...Map.groupBy(known.filter((r) => r.can !== 'no' && !there.has(r.kind) && !inTime(r, minutes)), (r) => r.kind).values()].map((same) => same.sort((a, b) => (a.start ?? 0) + a.minutes - (b.start ?? 0) - b.minutes)[0]);
  return { rows, top: rows.find((r) => r.can === 'yes') ?? null, long };
}

/** What came in for each work over all sessions: its name → { got, paid, played }. Time in which nothing has been paid yet is left out where the work still goes on, in the last session that has it. */
function ratesOf(sessions) {
  const all = new Map();
  for (const a of sessions.flatMap((s) => s.acts)) {
    const x = all.get(a.key) ?? { got: 0, paid: 0, played: 0, idle: 0 };
    all.set(a.key, { got: x.got + a.got, paid: x.paid + a.paid, played: x.played + a.played, idle: a.idle });
  }
  return all;
}
/** An hour of this work as they do it: { perHour, minutes, paid }, or null when they did not do it long enough or it brought nothing. A name that ends with "|" stands for all that begin so. */
function rateOf(rates, works) {
  const mine = [...rates].filter(([key]) => works.some((w) => (w.endsWith('|') ? key.startsWith(w) : key === w))).map(([, x]) => x);
  const sum = (f) => mine.reduce((n, x) => n + f(x), 0);
  const [got, paid, time] = [sum((x) => x.got), sum((x) => x.paid), sum((x) => Math.max(0, x.played - x.idle))];
  return !paid || got <= 0 || time < ENOUGH ? null : { perHour: nice((got / time) * HOUR), minutes: Math.round(time / MIN), paid };
}
/** Where they did it themselves their own rate counts. `reckoned` keeps what was worked out, to stand beside it. */
const withOwn = (rows, rates) => rows.map((r) => { const own = r.hour && rateOf(rates, r.works); return own ? { ...r, hour: { low: own.perHour, high: own.perHour }, reckoned: r.hour, sure: 'own', own } : r; });

module.exports = { GAP, chain, TIMES, ENOUGH, inTime, sideBySide, ratesOf, rateOf, withOwn };
