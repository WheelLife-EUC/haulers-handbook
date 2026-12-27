'use strict';

const QUIET_MS = 15000; // so long after they came in or got up again nothing is tracked and nothing followed before the card suggests something
const SOON_MS = 4000; // and so long after the last job is gone, or what they followed. The game needs a moment to track the next one
const HOLD_MS = 10000; // the line to the game is often cut for a moment, and the card stays that long
const CUT = new Set(['away', 'asleep', 'calling']); // the line says nothing, which can be over in a second. Every other state but "playing" says that they are not in the universe

/**
 * What to do now, on the card over the game, for a player who tracks no job and follows nothing. `ideas` lists what fits, the best first, each with a `key`. `fits` says whether one still does. `on` is its switch.
 * `again` hears when something else belongs on the card.
 * A job they just had, whether done or dropped, comes last among the ideas.
 * One idea stands there until it no longer fits or the player asks for another: numbers that move a little change nothing. The key for the card puts it away until a job was tracked.
 */
function createNowCard({ on, ideas, fits, again }) {
  let speaks = false; // does the game tell what goes on
  let playing = false; // the same, but a line that is cut for a moment doesn't count
  let taken = false; // a job is tracked, or they are down: then something else matters
  let end = null;
  let clock = null; // runs while nothing is tracked and nothing followed
  let quiet = false; // and has run out
  let idea = null;
  let away = false;
  let soon = false; // they have just had something to do
  const seen = new Set(); // what they have passed over
  const had = new Set(); // the jobs that were tracked

  function rest() { clearTimeout(clock); clock = null; quiet = false; idea = null; }
  const start = () => { clock = setTimeout(() => { quiet = true; again(); }, soon ? SOON_MS : QUIET_MS); soon = false; };
  const pick = () => { const all = ideas(); return all.find((x) => !seen.has(x.key) && !had.has(x.key)) ?? all.find((x) => !seen.has(x.key)) ?? all[0] ?? null; };
  return {
    /** Hears each time what goes on in the game, as `game()` has it. */
    game({ state, now }) {
      const was = [playing, taken].join();
      speaks = state === 'playing';
      if (speaks || !CUT.has(state)) { clearTimeout(end); end = null; playing = speaks; } else if (playing) end ??= setTimeout(() => { end = null; playing = false; rest(); again(); }, HOLD_MS);
      if (speaks) taken = !!now?.job || now?.happened?.what === 'down';
      if (now?.job) { away = false; seen.clear(); if (now.job.id) had.add(`job:${now.job.id}`); }
      if (!playing || taken) rest();
      if (!playing || now?.happened?.what === 'down') soon = false; else if (now?.job) soon = true;
      if ([playing, taken].join() !== was || (speaks && quiet && idea && !away && on() && !fits(idea))) again();
    },
    /** What belongs on the card, with `hidden` when it was put away. `busy`: they follow something, or a step of Guide me stands there. */
    now(busy = false) {
      if (!playing || taken || busy) { rest(); if (playing && busy) soon = true; return null; }
      if (!clock) start();
      if (!quiet || !on()) return null;
      if (speaks && !(idea && (away || fits(idea)))) idea = pick(); // without the line nobody knows enough for another one
      return idea && { ...idea, hidden: away };
    },
    /** Another idea. After the last one the first is there again. False: there is no other. */
    next() {
      if (!idea) return false;
      const { key } = idea;
      seen.add(key);
      const all = ideas();
      let found = all.find((x) => !seen.has(x.key));
      if (!found) { seen.clear(); seen.add(key); found = all.find((x) => x.key !== key); }
      away = false;
      if (found) idea = found;
      return !!found;
    },
    turn() { away = !!idea && !away; },
  };
}

module.exports = { createNowCard, QUIET_MS, SOON_MS, HOLD_MS };
