'use strict';

const NEXT = 2500; // between two looks at a page on which nothing is new
const SURE = 500; // a rank counts only when a second look says the same, because the bars grow while a page opens
const ENOUGH = 60; // looks in a row without news, then it waits until the mouse rests on the page again
const LATER = 3000; // so long the same words don't make it look again, when they stood on another page

/**
 * Reads the player's ranks without a press, as long as the page with them is open in the game. What the panel reads at the mouse gives the page away: `signs` says which names of that page it has, or ''.
 * Only then the whole page is read, `read`, again and again until it is closed. `take` writes ranks down and says what it did, `show` tells the player. `may`: is the game in front, and does the player want this.
 */
function createRankReader({ signs, read, take, show, may, now = Date.now, next = NEXT, sure = SURE, enough = ENOUGH, later = LATER }) {
  let visit = null; // the page that is open: what the last look said, and what of it was taken
  let missed = { words: '', at: -Infinity };

  async function look(v) {
    if (v !== visit) return;
    if (!may()) { visit = null; return; }
    const found = await Promise.resolve().then(read).catch(() => null);
    if (v !== visit) return;
    if (!may()) { visit = null; return; }
    if (found?.page !== 'reputation') {
      if (!found || !v.seen || v.gone) { visit = null; missed = { words: v.words, at: now() }; return; }
      v.gone = true; // one look can fail while the page moves
      v.timer = setTimeout(look, sure, v);
      return;
    }
    [v.seen, v.gone] = [true, false];
    const isNew = (r) => v.taken.get(r.id) !== r.min;
    const fresh = found.ranks.filter((r) => isNew(r) && v.last.get(r.id) === r.min);
    v.last = new Map(found.ranks.map((r) => [r.id, r.min]));
    if (fresh.length) {
      for (const r of fresh) v.taken.set(r.id, r.min);
      const got = take({ auto: true, page: found.page, ranks: fresh, jobs: [], money: null, crime: null, unsure: [] });
      if (got.ok) show(got);
    }
    v.idle = fresh.length ? 0 : v.idle + 1;
    if (v.idle >= enough) { visit = null; return; }
    v.timer = setTimeout(look, found.ranks.some(isNew) ? sure : next, v);
  }
  function open(words, ranks = []) {
    clearTimeout(visit?.timer);
    const v = visit = { words, last: new Map(), taken: new Map(ranks.map((r) => [r.id, r.min])), idle: 0, seen: false, gone: false, timer: null };
    return v;
  }

  return {
    /** Hears every reading at the mouse. */
    saw(lines) {
      if (visit || !may()) return;
      const words = signs(lines);
      if (!words || (words === missed.words && now() - missed.at < later)) return;
      look(open(words));
    },
    /** The key had the page read, and its `ranks` are written down. From there it goes on by itself. */
    began(ranks) {
      if (!may()) return;
      if (visit) { for (const r of ranks) visit.taken.set(r.id, r.min); return; }
      const v = open('', ranks);
      v.timer = setTimeout(look, next, v);
    },
    stop() { clearTimeout(visit?.timer); visit = null; },
    open: () => !!visit,
  };
}

module.exports = { createRankReader };
