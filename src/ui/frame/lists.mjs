// The lists of the web the pages stand on: what they are called, which of them are there, and the one line the window says about it. No element and no call in here, so tests need no window. Owner: builder "frame".
import { howOld, oldest } from '../parts/say.mjs';

/** The short names a page uses in `lists` and in view.missing(): the source, what it is called while it is on its way, and true where it is one thing and not many. */
export const LISTS = {
  cargo: ['uexCommodityPrices', 'cargo prices'], gear: ['uexItemPrices', 'gear prices'], ships: ['uexVehicleBuy', 'ship prices'], jobs: ['wikiMissions', 'jobs'], blueprints: ['wikiBlueprints', 'blueprints'], ranks: ['wikiFactions', 'ranks'], mining: ['wikiPlaces', 'places to mine'],
  patch: ['gameUpdate', 'changes of the patch'], places: ['uexTerminals', 'places'], map: ['gameMap', 'star map', true], keys: ['gameKeys', 'keys of the game'], law: ['gameLaw', 'crimes and fines'],
};
/** Is a list there? '' yes, 'coming' for the first time, 'never': it could not be loaded. */
export const missing = (name, sources) => { const list = sources.find((x) => x.name === LISTS[name][0]); return !list || list.savedAt != null ? '' : list.loading ? 'coming' : 'never'; };
/** Without them hardly a page has an answer: the line names them while they are missing. */
const BIG = ['cargo', 'gear', 'ships', 'jobs', 'blueprints', 'ranks', 'mining', 'places'];

/** The sites by their work, in the order in which they are named, and what a page takes from each: after "down," stands only what one can see there. */
const SITES = [
  ['uex', 'price site', ({ area, page }) => (area === 'places' ? 'places' : ['sell', 'jobs', 'mine', 'ships'].includes(area) || ['home', 'results', 'progress-goal'].includes(page) ? 'prices' : null)],
  ['cstone', 'shop site', ({ area, page }) => (['sell', 'ships'].includes(area) || page === 'results' ? 'shops' : null)],
  ['wiki', 'wiki', ({ area, page }) => (/wikelo|trade$/.test(page) ? 'trades' : /^blueprint/.test(page) ? 'blueprints' : /^help-guide/.test(page) ? 'guides' : { jobs: 'jobs', home: 'jobs', progress: 'ranks', mine: 'places', ships: 'ships' }[area] ?? (page === 'results' ? 'jobs' : null))],
  ['github', 'game file site', ({ page }) => ({ 'help-keys': 'keys', 'help-law': 'crimes', 'places-map': 'places', way: 'places', news: 'changes' })[page] ?? null],
];
const [and, big] = [(names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]), (words) => words.replace(/^./, (c) => c.toUpperCase())];
/** "Getting UEX cargo prices" says nothing to a player: the site goes, and so does what stands behind the comma. */
const plain = (label) => { const words = label.replace(/^(UEX|CStone|Wiki) /, '').replace(/,.*$/, ''); return /^[A-Z][a-z]/.test(words) ? words[0].toLowerCase() + words.slice(1) : words; };

/**
 * The one line under the line about the player, the first that is true, or null when all is well: { words, line, sign, tone, done, of, buttons: names of what they do }. A button is 'try' (ask the sites again), 'save' (try to write it down again) or 'read' (seen, put it away).
 * stuck: the row of saved() that can't be written, { kind, stuck }. trouble: home().trouble, what became of the notes at the start. hasData: boot().hasData. sources: sources(). offline: what the news "data" said last. getting: what is being fetched, { label, done, of } (news "progress"). at: { area, page } the page on show. said: the list the page itself says is missing, or true when it says that nothing could be loaded.
 */
export function noteOf({ stuck = null, trouble = null, hasData = true, sources = [], offline = null, getting = null, at = {}, said = null }) {
  if (at.area === 'settings') return null; // those pages say the same with their large line
  if (stuck) return { sign: 'warn', tone: 'care', words: `Your ${stuck.kind === 'settings' ? 'settings' : 'notes'} can't be saved. ${stuck.stuck} What you change now is lost when the helper closes.`, button: 'save' };
  if (trouble && !/nothing you write down is saved/.test(trouble)) return { sign: 'warn', tone: 'care', words: trouble, button: 'read' }; // that one is `stuck` now, for as long as it is true
  const loading = sources.some((s) => s.loading); const off = offline ?? sources.some((s) => s.offline); const every = 'The helper tries again every half hour.';
  if (!hasData) {
    if (at.page === 'home') return null; // Home says it large, with the bar
    if (loading) return { sign: 'clock', words: `Getting ${getting?.label ? plain(getting.label) : 'prices, ships and jobs'}. The first time takes about half a minute.`, done: getting?.done ?? sources.filter((s) => s.done || s.savedAt != null).length, of: getting?.of ?? sources.length };
    if (said || !sources.length) return null;
    const why = sources.find((s) => s.error)?.error.replace(/\.$/, ''); return { sign: 'warn', tone: 'care', words: `The data could not be loaded${off ? ': this PC is offline' : why ? `: ${why}` : ''}. ${every}`, button: 'try' };
  }
  const there = sources.filter((s) => s.savedAt != null); const failed = there.filter((s) => s.error); const age = (list) => howOld(oldest(list.map((s) => s.savedAt)), 'ago');
  if (off && there.length) return { sign: 'warn', tone: 'care', words: `No internet. You see what was saved ${age(failed.length ? failed : there)}.`, button: 'try' };
  const down = SITES.map(([host, name, takes]) => ({ name, what: takes(at), list: failed.filter((s) => s.host === host) })).filter((x) => x.list.length && x.what);
  if (down.length) {
    const names = down.map((x) => x.name); const one = down.length === 1; const old = age(down.flatMap((x) => x.list));
    return { sign: 'warn', tone: 'care', words: `${big(and(names))} down, ${one ? down[0].what : 'data'} from ${old}`, line: `The ${and(names)} ${one ? "isn't" : "aren't"} answering. You see ${one ? `its ${down[0].what}` : 'their data'} from ${old}; the helper tries again every half hour.`, button: 'try' };
  }
  const gone = BIG.filter((name) => name !== said && missing(name, sources)).map((name) => LISTS[name][1]);
  if (gone.length) return loading ? { sign: 'clock', words: `Still loading: ${gone.join(', ')}. The pages fill in by themselves.` } : { sign: 'warn', tone: 'care', words: `Not loaded: ${gone.join(', ')}. ${every}`, button: 'try' };
  return null;
}
