'use strict';

const HOLD_MS = 10000; // the line to the game is often cut for a moment, and the card stays that long

/**
 * The job that the game tracks, on the card over the game, each time and without a press. `tracked` says what stands there now, or null. `again` hears when it is over because the game fell silent.
 * The key for the card hides it for this one job only: the next one that is tracked is there again, and so is this one when it is tracked anew.
 */
function createJobCard({ tracked, again }) {
  let last = null; // what stood there while the game spoke
  let live = false;
  let end = null; // when the game fell silent, until then what stood there stays
  let hidden = null; // the job that was put away
  return {
    /** Hears each time whether the game tells what goes on. */
    game(speaks) {
      if (speaks === live) return;
      live = speaks;
      clearTimeout(end);
      if (!live) end = setTimeout(() => { last = null; again(); }, HOLD_MS);
    },
    /** What belongs on the card, with `hidden` when it was put away. */
    now() {
      if (live) { last = tracked(); if (last?.key !== hidden) hidden = null; }
      return last && { ...last, hidden: last.key === hidden };
    },
    turn() { hidden = this.now()?.hidden ? null : last?.key ?? null; },
  };
}

module.exports = { createJobCard, HOLD_MS };
