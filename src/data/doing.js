'use strict';
// Mining and salvage as one does them, for the small card over the game: what each short step of a way to earn (coach/steps.json) still needs so that somebody who never did it can.
// Every sentence comes out of an answer of Help (coach/howto.json) by its place there, or is the way's own, so the card never says something else than the help behind it.

/**
 * `at` is where a step is done: get (where the ship is for rent or the tools are sold), rocks, refinery or buyer. `go` is the flight there and nothing else, `near` a step that begins with it. `walk` is the spot in that place (inside.js).
 * `how` has numbers for the sentences of the way's own step [answer, [places]] for those of Help, and what neither has. `NOTE` is what the answer adds at its end. `first` is what comes before the step itself, and has a tick of its own.
 */
const NOTE = 'note';
const RENT = { at: 'get', walk: 'rental', how: [0, 1, ['rent-ship', [0, 2, 3, 4]]] };
const ACCEPT = ['take-job', [3, 4]];
const TAKE = { how: [0, 1, ACCEPT] };
const WRECK = { how: [0, ['take-job', [5]], ['quantum-travel', [2, 4, 6, 7]]] };
const SCAN = ['scan', [1]];
const CRACK = ['mine-with-ship', [2, 3, 4, 5, 6, 7, NOTE]];
const ROUND = 'Go from rock to rock until your ship is full.';
const REFINE = { at: 'refinery', walk: 'refinery', how: [['refine-ore', [1, 2, 3, 4, 5]]] };
const COLLECT = { title: 'Pick up what was refined', at: 'refinery', walk: 'refinery', how: [['refine-ore', [6, NOTE]]] };
const SELL = { at: 'buyer', how: [['sell-cargo', [3, 4, 5]]] };
const BEAM = 'Take your tractor beam in your hand and point at the box.'; // the one of Help leans on the sentence before it
const BOXES = ['use-tractor-beam', [2, 3, 5, 6]];
const ELEVATOR = ['use-freight-elevator', [0, 3, 4, 5]];

/** Way -> `ore`, how its rocks are mined, or `goods`, what a wreck gives, and one row for each of its short steps. */
const DOING = {
  'ship-mining-rented': { ore: 'ship', steps: [RENT, { at: 'rocks', go: true }, { at: 'rocks', how: [0, SCAN, ['mine-with-ship', [2]]] }, { how: [CRACK, ROUND] }, REFINE, { ...SELL, first: COLLECT }] },
  'roc-mining': {
    ore: 'roc', steps: [RENT, { how: [0, ['mine-with-vehicle', [0]]] }, { at: 'rocks', go: true, lands: true }, { at: 'rocks', how: [0, SCAN] }, { how: [0, ['mine-with-vehicle', [3, 4, 5, 6]], ['mine-with-ship', [NOTE]]] }, SELL],
  },
  'hand-mined-gems': {
    steps: [{ at: 'get', walk: 'shops', how: [0, ['buy-in-shop', [0, 1, 3]], 1] }, TAKE, { how: [0, 1, ['quantum-travel', [2, 4, 6, 7]]] }, { how: [['mine-by-hand', [2, 3]], 0, ['mine-by-hand', [5, 6, NOTE]]] }, { how: [0, ELEVATOR] }],
  },
  'crew-mining': { ore: 'ship', steps: [RENT, { how: [0, ['crew-ship', [0, 1, 3]]] }, { at: 'rocks', near: true, how: [1, SCAN, ['mine-with-ship', [2]]] }, { how: [0, CRACK] }, REFINE, { ...SELL, first: COLLECT }] },
  'rented-salvage-ship': { steps: [RENT, TAKE, WRECK, { how: [0, ['scrape-hull', [3, 4]], 2, ['scrape-hull', [5]]] }, { how: [0, ELEVATOR] }] },
  'salvage-claims': { goods: 'Recycled Material Composite', steps: [RENT, TAKE, WRECK, { how: [0, BEAM, BOXES] }, { how: [0, ['scrape-hull', [3, 4, 5]], 1] }, { ...SELL, how: [...SELL.how, 1] }] },
  'crew-salvage': { steps: [RENT, TAKE, { how: [0, BEAM, BOXES] }, { how: [0, ['scrape-hull', [3, 4]], 1, 2, ['scrape-hull', [5]]] }, { how: [0, ['refine-ore', [0, 1, 2, 3, 4, 5]]] }, { how: [0, ['sell-cargo', [3, 4, 5]]], first: { ...COLLECT, at: null } }] },
};

/** A round of mining or salvage, by the keys of its steps, see dig() in api/next.js. */
const ROUNDS = {
  mining: { go: { at: 'rocks', go: true }, fill: { at: 'rocks', how: [SCAN, CRACK, ROUND] }, refine: REFINE, collect: { at: COLLECT.at, walk: COLLECT.walk, how: COLLECT.how }, sell: SELL },
  salvage: { go: { at: 'rocks', go: true }, fill: { at: 'rocks', how: [SCAN, ['scrape-hull', [1, 2, 3, 4, 5]]] }, sell: SELL },
};

/** What a step of a trade run or of a way there needs on the card on top of what it says anyway, by its kind, and for the ground at the end of a way by the answer behind it. */
const TRADE = {
  buy: ['buy-and-load-cargo', [4]], sell: ['sell-cargo', [3, 4, 5]], refine: ['refine-ore', [1, 2]], confirm: ['refine-ore', [5]],
  wait: ['buy-and-load-cargo', [5]], call: ['call-ship', [0, 3, 4]], up: ['take-off', [0, 1, 2, 4, 5, 7]], rise: ['take-off', [0, 1, 5, 7]], down: ['land', [3, 5]], store: ['store-ship', [4]], lift: ['use-tractor-beam', [2, 5, 6]], raise: ['use-freight-elevator', [0, 1, 2]],
};
const GROUND = { 'mine-with-ship': [2, 3, 4, 5, 6, 7, NOTE], 'mine-with-vehicle': [3, 4, 5, 6], 'mine-by-hand': [4, 5, 6, NOTE], 'scrape-hull': [4, 5] };

/** Does a sentence name this key? A single letter only as a word of its own. */
function names(text, keys) {
  const key = keys.replace(/^hold (?:and release )?/i, '');
  return key.length > 1 ? text.toLowerCase().includes(key.toLowerCase()) : new RegExp(`(?<!\\w|\\+ ?)${key}(?!\\w)`).test(text);
}
/** { how, keys } out of `answer(id)`, for a list as it stands in `how`. `own` are the sentences of the way itself. Of the keys only those that a sentence names. */
function readOut(list, { answer, own = [] }) {
  const got = { how: [], keys: [] };
  for (const x of list) {
    if (typeof x === 'string') { got.how.push(x); continue; }
    if (typeof x === 'number') { if (own[x]) got.how.push(own[x]); continue; }
    const a = answer(x[0]);
    if (!a) continue;
    const said = x[1].map((i) => (i === NOTE ? a.note : a.steps[i])).filter(Boolean);
    got.how.push(...said);
    got.keys.push(...a.keys.filter(({ keys }) => names(said.join(' '), keys)));
  }
  return got;
}

module.exports = { DOING, ROUNDS, TRADE, GROUND, NOTE, BEAM, readOut };
