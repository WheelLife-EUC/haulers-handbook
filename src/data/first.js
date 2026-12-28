'use strict';
// What Home says first. Everything is handed in, so each line of the order can be tried on its own, and what takes time to work out comes as a function that is asked only when its line is reached.

const MIN = 60000;
const DOWN = 10 * MIN; // after that somebody has come, or they gave up
const DEAD = 60 * MIN; // so long it helps to know where one's things are
const HURRY = 10 * MIN; // left for the tracked job
const LOW = 0.2; // the share from which on a gauge is trouble
const WORSE = 5; // and how many points further it has to fall to be trouble again
const LEAST = 5000; // what a run has to bring, otherwise a job is the better idea

const STEP = /^(\w+) (\d+)\/(\d+) (\w+) of (.+?) (to|from|at) (.+)$/;
/** "Deliver 3/5 SCU of Agricium to Area 18" taken apart. Null when the game words it another way. `spell` writes the places as the lists do. */
function taskOf(step, spell = (text) => text) {
  const [, verb, a, b, unit, what, how, place] = STEP.exec(spell(String(step ?? ''))) ?? [];
  if (!verb) return null;
  const [have, all] = [Number(a), Number(b)];
  return { verb, have, all, left: Math.max(0, all - have), unit, what, how, place };
}

const points = (share) => Math.round(share * 100);
const inGame = (game) => (game?.state === 'playing' ? game.now : null);
const lowOf = (g) => (g?.low ?? []).filter((x) => x.share < LOW).sort((a, b) => a.share - b.share);
/** "low:jump fuel:10" -> ['low:jump fuel', 10] */
const parts = (key) => { const i = String(key).lastIndexOf(':'); return [String(key).slice(0, i), Number(String(key).slice(i + 1))]; };
/** Is this trouble put away? An accident as long as there is no other one, a CrimeStat until it is higher, a gauge until it has fallen five points further. */
function isAway(away, key) {
  const [name, n] = parts(key);
  return [...away].some((k) => { const [put, m] = parts(k); return put === name && (name === 'wanted' ? n <= m : name.startsWith('low:') ? n > m - WORSE : n === m); });
}
/** What was put away and got better since counts from there, so that it is trouble again when it falls back. */
function settle(away, game) {
  const g = inGame(game);
  const known = new Map(lowOf(g).map((x) => [`low:${x.what}`, points(x.share)]));
  return new Set([...away].map((key) => { const [name, m] = parts(key); return name === 'wanted' ? `${name}:${Math.min(m, g?.crime ?? m)}` : known.has(name) ? `${name}:${Math.max(m, known.get(name))}` : key; }));
}

/**
 * The first line that is true: { kind, …facts, rest, more }. `rest` are the kinds that are true too, in this order, and `more` is the same with their facts. Null when there is nothing to say.
 * Trouble carries a `key`: whoever puts it away hands that back in `away`.
 */
function first({ now, game = null, player = null, timers = [], guide = null, followed = null, best = () => null, job = () => null, earn = () => null, spell, away = new Set() }) {
  const g = inGame(game);
  const { ship = null, money = null, crime: told = null } = player ?? {};
  const lines = [];
  const trouble = (key, x) => { if (!isAway(away, key)) lines.push({ ...x, key }); };

  const { what: accident, at, path = null, help } = g?.happened ?? {};
  if ((accident === 'down' && now - at < DOWN) || (accident === 'dead' && now - at < DEAD)) trouble(`${accident}:${at}`, { kind: accident, at, path, help });
  const crime = g?.crime ?? told;
  if (crime >= 1) trouble(`wanted:${crime}`, { kind: 'wanted', crime, help: 'wanted-by-law' });
  for (const { what, share, help } of lowOf(g)) trouble(`low:${what}:${points(share)}`, { kind: 'low', what, share, help });

  const j = g?.job && { ...g.job, left: g.job.endsAt ? Math.max(0, g.job.endsAt - now) : null, todo: taskOf(g.job.step, spell) };
  const hurry = !!j && j.left != null && j.left < HURRY;
  const same = !!j && followed?.kind === 'job' && !!followed.tracked; // they follow the job that the game tracks: the game knows better how far they are
  if (hurry) lines.push({ kind: 'hurry', job: j });
  if (same && !hurry) lines.push({ kind: 'job', job: j });
  if (followed && !same) lines.push({ kind: 'follow', follow: followed });
  if (guide) lines.push({ kind: 'guide', step: guide });
  if (j && !hurry && !same) lines.push({ kind: 'job', job: j });
  for (const timer of timers) if (timer.over) lines.push({ kind: 'timer', timer });

  /** What pays best. Whoever is on a run has that already. */
  function pays() {
    if (ship == null || money == null) return { kind: 'ask', ask: ship == null ? 'ship' : 'money' };
    if (followed?.kind === 'run' || followed?.kind === 'dig') return null;
    const run = best();
    if (run?.profit >= LEAST) return { kind: 'run', run };
    const work = job();
    if (work) return { kind: 'work', work };
    const way = earn();
    return way && { kind: 'earn', way };
  }
  const pay = pays();
  if (pay) lines.push(pay);

  const [answer, ...more] = lines;
  return answer ? { ...answer, rest: more.map((x) => x.kind), more } : null;
}

module.exports = { LEAST, first, taskOf, settle };
