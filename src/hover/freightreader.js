'use strict';

const NEXT = 2500; // between two looks at a list on which nothing is new
const SURE = 500; // a list counts only when a second look says the same
const EMPTY = 4; // looks in a row, NEXT apart, until an empty list counts: the game is slow to fill it
const ENOUGH = 120; // looks in a row without news, then it waits until the mouse rests on the screen again. An elevator takes a while
const LATER = 3000; // so long the same words don't make it look again, when they stood on another screen

/**
 * Reads the Freight Manager without a press, as long as it is open in the game, in the way ranks.js reads the ranks: what the panel reads at the mouse gives it away (`signs`), then the whole window is read (`read`) until it is closed.
 * `take` writes down what it showed and says what is new, `show` tells the player. `may`: is the game in front, does the player want this, and is the place known.
 */
function createFreightReader({ signs, read, take, show, may, now = Date.now, next = NEXT, sure = SURE, enough = ENOUGH, later = LATER }) {
  let visit = null; // the screen that is open: what the last look said, how often in a row, and what was taken last
  let missed = { words: '', at: -Infinity };

  async function look(v) {
    if (v !== visit) return;
    if (!may()) { visit = null; return; }
    const found = await Promise.resolve().then(read).catch(() => null);
    if (v !== visit) return;
    if (!may()) { visit = null; return; }
    if (!found?.here) {
      if (!found || !v.seen || v.gone) { visit = null; missed = { words: v.words, at: now() }; return; }
      v.gone = true; // one look can fail while the screen moves
      v.timer = setTimeout(look, sure, v);
      return;
    }
    [v.seen, v.gone] = [true, false];
    const is = found.store || found.refused ? JSON.stringify([found.store, found.refused]) : '';
    v.same = is === v.last ? v.same + 1 : 1;
    v.last = is;
    const isNew = is !== '' && is !== v.taken;
    const due = isNew && v.same >= (found.store?.empty ? EMPTY : 2);
    if (due) {
      v.taken = is;
      const got = take(found);
      if (got?.lines.length) show(got);
    }
    v.idle = due ? 0 : v.idle + 1;
    if (v.idle >= enough) { visit = null; return; }
    v.timer = setTimeout(look, isNew && !due && !found.store?.empty ? sure : next, v);
  }

  return {
    /** Hears every reading at the mouse. */
    saw(lines) {
      if (visit || !may()) return;
      const words = signs(lines);
      if (!words || (words === missed.words && now() - missed.at < later)) return;
      look(visit = { words, last: null, same: 0, taken: '', idle: 0, seen: false, gone: false, timer: null });
    },
    stop() { clearTimeout(visit?.timer); visit = null; },
    open: () => !!visit,
  };
}

module.exports = { createFreightReader };
