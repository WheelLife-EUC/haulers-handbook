'use strict';
const { readFile, saveFile, whyNot } = require('./data/store');

const DEFAULTS = {
  hover: true, // the panel that appears over the game by itself
  hoverMissions: true,
  readRanks: true, // read the ranks by itself while the page with them is open in the game. Like the panel only as long as `hover` is on
  readStore: true, // read what lies in a store by itself while the Freight Manager is open in the game. As the ranks, and only while the game says where the player is
  notePrices: true, // note the prices of a cargo kiosk or a shop for gear by itself while it is open in the game. On this PC, and again only as long as `hover` is on
  autoSend: false, // send the prices of a shop to UEX by themselves once the player has said which shop it was. Off with the key
  readRefinery: true, // start the timer of an order at a refinery by itself while its page is open in the game. Again only as long as `hover` is on
  look: 'slim', // what that panel looks like
  scanTold: 0, scanPressed: 0, // how many cards have named the key for more, and how often it was pressed, see hover/hint.js
  hoverFollow: false, // open whatever the panel shows in the window too
  panelLetters: 'normal', panelMore: false, panelCorner: '', // how large that panel writes, whether it says more, and where it stands. Without a corner beside the thing
  onTop: false,
  strip: false, // the step of "Guide me" over the game
  stripCorner: 'bottom-left', // the game needs the others: map, tracked contract, ammunition
  stripAt: null, // where the player has put it by hand, { x, y } from 0 to 1 as in strip.js. Then the corner doesn't count, until one is picked again
  inStream: false, // what the helper shows over the game can be seen in streams and recordings. Only whoever wants that turns it on: it tells where they are and what they do
  speak: false, // read each new step aloud
  showHelp: true, // the first two steps of help over the game, when the player is down or lost something
  keys: { window: 'Control+Alt+H', hover: 'Control+Alt+J', scan: 'Control+Alt+K', page: 'Control+Alt+R', step: 'Control+Alt+N', back: 'Control+Alt+B', strip: 'Control+Alt+G', move: 'Control+Alt+M', swap: 'Control+Alt+L' },
  scu: 46, budget: 50000, system: '', legalOnly: true, shipId: '',
  at: null, // where the player was last: { place: 'Area 18, ArcCorp', name: 'Area 18', system, by: 'game' or 'you', seen }. The place carries its surroundings, since only then every flight from there is known
  avoidMarked: false, // leave the places marked as dangerous out of runs, loops and rounds. Off: they only warn
  selling: '', // the list under "Sell what I have", the way a link carries it
  runsFrom: '', // which trade run was looked at last, the best from here or the best anywhere
  refining: null, stripped: null, // the ore on the page "Refine" last, { key, scu }, and the load on "Sell it all at once", { catalog id: SCU }
  jobs: {}, // the filters set by hand on the page "Jobs", and `table` if its list stands as one. Only what is set
  game: false, // the line to the game
  gameJob: true, // open the page of a job when the player starts to track it
  jobCard: true, // what to do next in the job the game tracks, over the game
  nowCard: true, // an idea what to do, over the game, when no job is tracked and nothing followed
  gameNotes: true, // say over the game that a job runs out
  cargoLog: true, // work out what is aboard their ship from the money, the counter and the run they follow
  gameAsked: false, // the offer on the start page was answered
  gamePort: 2942, // where the game listens, for whoever changed it there
  letters: 0, // how large the window writes. 0 as long as nobody chose
  background: '', backgroundDark: 85, // the player's own picture behind the window, a file in the data folder, and how dark it is in percent
  home: '', newsSeen: '', // parts of Home that were added or taken off by hand, "+read -notes", and the patch whose news were read
  bounds: null, maximized: false,
};
const MARKS = ['newsSeen', 'scanTold', 'scanPressed']; // these the helper notes for itself, so nobody has set them

const CORNERS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'];
const ONE_OF = {
  look: ['slim', 'price', 'drawing'], stripCorner: CORNERS, panelCorner: ['', ...CORNERS], panelLetters: ['small', 'normal', 'large'],
  letters: [0, 1, 1.25, 1.5], backgroundDark: [75, 85, 92], runsFrom: ['', 'here', 'any'],
};
const LOAD = 100; // things in one load, letters in one filter
const isList = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
/** The filters of the page "Jobs", and what each is. */
const FILTERS = { type: 'string', minutes: 'number', system: 'string', solo: 'boolean', blueprintsOnly: 'boolean', events: 'boolean', at: 'string', show: 'string', by: 'string', table: 'boolean' };
const isFilter = (x, kind) => typeof x === kind && (kind === 'number' ? x > 0 && x < Infinity : !!x && String(x).length <= LOAD);
/** What belongs to a setting with more than one part. `scu` is null as long as nobody typed an amount. */
const PARTS = {
  stripAt: ({ x, y }) => ({ x, y }), at: ({ place, name, system, by, seen }) => ({ place, name, system, by, seen }), refining: ({ key, scu = null }) => ({ key, scu }),
  jobs: (all) => Object.fromEntries(Object.entries(FILTERS).filter(([name, kind]) => isFilter(all[name], kind)).map(([name]) => [name, all[name]])),
};
const copy = (x) => structuredClone(x);
const frozen = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(frozen); Object.freeze(x); } return x; };
/** Keep a new value only if it is the same kind of thing as the default. */
function accept(key, value) {
  const base = DEFAULTS[key];
  if (Object.hasOwn(ONE_OF, key)) return ONE_OF[key].includes(value);
  if (key === 'bounds') return value === null || (typeof value === 'object' && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(value[k])));
  if (key === 'stripAt') return value === null || (isList(value) && [value.x, value.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1));
  if (key === 'at') return value === null || (!!value?.place && !!value.name && [value.place, value.name, value.system].every((x) => typeof x === 'string') && ['game', 'you'].includes(value.by) && Number.isFinite(value.seen));
  if (key === 'refining') return value === null || (!!value?.key && typeof value.key === 'string' && (value.scu == null || (Number.isFinite(value.scu) && value.scu > 0)));
  if (key === 'jobs') return isList(value);
  if (key === 'stripped') return value === null || (isList(value) && Object.keys(value).length <= LOAD && Object.values(value).every((scu) => Number.isFinite(scu) && scu >= 0));
  if (key === 'background') return typeof value === 'string' && /^(?:[\w-]+\.\w+)?$/.test(value); // no way out of the folder
  if (key === 'selling' && value?.length > 20000) return false;
  if (key === 'gamePort') return Number.isInteger(value) && value >= 1024 && value <= 65535;
  if (typeof base === 'number') return Number.isFinite(value) && value >= 0;
  return typeof value === typeof base && value !== null;
}
/** What an older helper saved under another name. */
const renamed = ({ illegal, follow }) => ({ ...(typeof illegal === 'boolean' && { legalOnly: !illegal }), ...(typeof follow === 'boolean' && { hoverFollow: follow }) });

function createSettings(file) {
  let now = copy(DEFAULTS);
  const merge = (patch) => {
    for (const [k, v] of Object.entries(patch ?? {})) {
      if (!Object.hasOwn(DEFAULTS, k) || !accept(k, v)) continue;
      if (k === 'keys') { for (const [name, combo] of Object.entries(v)) if (Object.hasOwn(DEFAULTS.keys, name) && typeof combo === 'string') now.keys[name] = combo; } else now[k] = copy(v && PARTS[k] ? PARTS[k](v) : v);
      if (k === 'stripCorner' && !patch.stripAt) now.stripAt = null;
    }
  };
  let held = false; // the file is there, but another program keeps it shut. Then it must not be written over with the defaults
  let fresh = false;
  let failed = null; // what the last try to open or to save it ended with
  try {
    const text = readFile(file);
    fresh = text === null;
    if (!fresh) {
      now.hover = false; // the player may have turned the panel off, so without a clear "on" in the file nothing looks at the screen
      const saved = JSON.parse(text);
      merge({ ...renamed(saved ?? {}), ...saved });
    }
  } catch (err) { now.hover = false; held = !!err.code; failed = err; } // a damaged one: the defaults do
  const damaged = !!failed && !held;
  let saved = true;
  function save() {
    try {
      if (held) throw failed;
      saveFile(file, JSON.stringify(now, null, 1));
      saved = true;
    } catch (err) { saved = false; failed = err; console.error('The settings could not be saved:', err.message); }
  }
  let shown = null;
  const get = () => (shown ??= frozen(copy(now)));
  return {
    /** Nothing was saved yet: this is the very first start. */
    fresh,
    /** Another program kept the file shut at the start, so nothing can be saved and these are not the player's settings. */
    shut: held,
    /** The file was there and could not be understood: what the player had chosen is lost, and nobody knows what it was. */
    damaged,
    /** Why they can't be saved, in one sentence for the player, and null when they can. What is not saved yet is tried once more. */
    stuck() { if (!saved) save(); return held || !saved ? whyNot(failed, file) : null; },
    /** The same copy for everybody until something changes, which nobody can write into: while a page is made this is asked thousands of times. */
    get,
    /** A change counts at once, also when it can't be saved: a key that turns the panel off has to work with a full disk too. */
    set(patch) {
      merge(patch);
      shown = null;
      save();
      return get();
    },
    /** The helper closes: one more try for what could not be saved. */
    keep() { if (!saved) save(); },
  };
}

module.exports = { createSettings, DEFAULTS, MARKS };
