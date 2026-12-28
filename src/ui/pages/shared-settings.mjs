// What the pages of Settings share: the parts with what each stands at now, the line to the game, what came of the last try to get new lists, and every switch by the names a player gives it.
import { and, bytes, few, hoverPanel, howOld, keyField, main, num, oldest, ownKeys, percent, plural, rows, start } from '../parts/index.mjs';

/** Control+Alt+K as one reads it. */
export const said = (combo) => ownKeys(combo).join(' + ');
/** 5.0 for 5.0.0, 4.10.3 as it is. */
export const patchOf = ({ update, wiki }) => (update?.newer ? update.patch : wiki?.split('-')[0] ?? '').replace(/^(\d+\.\d+)\.0$/, '$1');

/** The sizes of the letters, and the one that counts. As long as nobody chose, the window takes one by itself; the frame says which. */
export const SIZES = [1, 1.25, 1.5];
export const sizeOf = (view) => view.size ?? (view.settings.letters || 1);

/**
 * What all these pages are drawn from. Of the game only what they say, so that a step the player walks draws nothing anew.
 * counts: this page says how far the lists are. The others hear nothing of it, or a key that waits to be pressed would be gone with every list that comes in.
 */
export async function ask(view, counts = false) {
  const [hover, game, lists, saved, boot] = await Promise.all(['hoverStatus', 'game', 'sources', 'saved', 'boot'].map((name) => view.call(name)));
  const sources = counts ? lists : lists.map(({ name, host, savedAt, error, offline, loading }) => ({ name, host, savedAt, error, offline, loading: loading && savedAt == null }));
  return { hover: { state: hover.state, message: hover.message, on: hover.on, keys: hover.keys }, game: Object.fromEntries(HEARD.map((k) => [k, game[k]])), sources, saved, versions: boot.versions, hasData: boot.hasData };
}
const HEARD = ['on', 'key', 'kept', 'todo', 'state', 'says'];
/** live() of these pages: true when this news of the game changes nothing here. */
export const same = (game, view, data) => HEARD.every((k) => game[k] === data.game[k]);

/** A button that asks something first and is gone meanwhile: once that is answered the focus stands on it again. `back` is a kept() that names it. */
export function asker(back, name, button) { if (back.value === name) queueMicrotask(() => { back.value = null; if (button.isConnected) button.focus({ preventScroll: true }); }); return button; }

const told = {};
/** A short note. It takes the place of the last one about the same thing, which is no longer true by now. Without words that one only goes. */
export function tell(view, about, words = null, more = {}) { told[about]?.remove(); told[about] = words && view.toast(words, more); }

// --- The line to the game ---
const TALKS = ['playing', 'menu', 'loading', 'soon', 'other'];
const after = (says) => says.replace(/^.*?[.…](\s|$)/, ''); // what stands large is not said twice
/**
 * How the line to the game is: is (never, off, talks, calling, away, asleep, odd, key, wrong, unset), the one large line, what the service says besides, and the short words for a row and for a switch.
 */
export function lineOf({ on, key, state, says }) {
  const is = !on ? (key ? 'off' : 'never') : TALKS.includes(state) ? 'talks' : state;
  const [words, row, turned] = {
    talks: ['Connected to the game', 'connected', 'On'],
    calling: ['Looking for the game', 'looking for the game', 'On, no answer'],
    away: ["The game isn't answering", 'not answering', 'On, no answer'], asleep: ["The game isn't answering", 'not answering', 'On, no answer'],
    odd: ["The helper doesn't understand the game's answer", 'answer not understood', 'On, no answer'],
    key: ['The game needs its passphrase', 'needs its passphrase', 'On, no passphrase'], unset: ['The game has no passphrase yet', 'needs its passphrase', 'On, no passphrase'],
    wrong: ['The game turned this passphrase down', 'passphrase turned down', 'On, no passphrase'],
    off: ['Listening is switched off', 'switched off', 'Off'], never: ['Connect the game in four steps', 'not connected', 'Off'],
  }[is];
  return { is, words, row, turned, line: is === 'key' ? says : is === 'off' || is === 'never' ? '' : after(says) };
}
/** The passphrase away, and the switch with it: without one the helper would only knock at a shut door. */
export async function forgetKey(view) { try { await view.call('gameForget'); } finally { await view.call('setSettings', { game: false }); } tell(view, 'game', 'The passphrase is forgotten.'); }

// --- The sites and their lists ---
/** The sites are called by what they do: the name, what one sees of it, and what is missing without it. Their own names stand only at the lists themselves. */
const SITES = { uex: ['the price site', 'its prices', 'no prices'], cstone: ['the shop site', 'its shops', 'no shops'], wiki: ['the wiki', 'its lists', 'none of its lists'], github: ['the game file site', 'its lists', 'none of its lists'] };
/**
 * What the last try to get new lists left undone, null when all came: the large line, the line under it, and what deleting the lists would mean now (`until`).
 * `all`: nothing came from anywhere, so no single list is marked. When the internet itself is gone no site is blamed for it.
 */
export function trouble(sources) {
  const bad = sources.filter((s) => s.error); if (!bad.length) return null; const offline = bad.some((s) => s.offline); const hosts = Object.keys(SITES);
  const down = hosts.filter((host) => sources.some((s) => s.host === host) && sources.every((s) => s.host !== host || s.error)); const all = offline || down.length === hosts.length;
  const at = oldest(bad.map((s) => s.savedAt)); const say = (words, seen, until) => ({ all, words, line: `${at == null ? 'Nothing is saved yet.' : `You see ${seen} ${howOld(at, 'ago')}.`} The helper tries again every half hour.`, until });
  if (all) return offline ? say('No internet', 'what was saved', 'you have none until it is back') : say('No site is answering', 'what was saved', 'you have none until one does');
  if (down.length > 1) return say(`${start(and(down.map((host) => SITES[host][0])))} aren't answering`, 'their lists from', 'you have none of theirs until they do');
  if (down.length) { const [name, seen, none] = SITES[down[0]]; return say(`${start(name)} isn't answering`, `${seen} from`, `you have ${none} until it does`); }
  return say(`${plural(bad.length, 'list')} could not be refreshed`, 'what was saved', 'some of them may be missing for a while');
}
/** How old the prices are: "13 hours old", "new" in the first two minutes. */
export function pricesOf(sources) {
  const at = oldest(['uexCommodityPrices', 'uexItemPrices'].map((name) => sources.find((s) => s.name === name)?.savedAt)); const old = howOld(at);
  return at == null ? null : old === 'just now' ? 'new' : old.replace(', old', ' old');
}
export const here = (sources) => sources.filter((s) => s.savedAt != null).length;
/** The button that gets every list anew. While they come it says so, counts them and takes no second press; what came of it is said at the end. */
export function getter(view, sources, words) {
  const comes = sources.some((s) => s.loading); const done = sources.filter((s) => s.done).length;
  const go = async () => { const work = view.call('refresh', { force: true }); view.again(); const got = await work; view.again(); tell(view, 'lists', got.some((s) => s.error) ? "Some sites didn't answer. You still see what was saved." : 'Everything is up to date.'); };
  return main({ sign: 'again', words: comes ? 'Getting it…' : words, busy: comes ? (done ? { done, of: sources.length } : {}) : null, go });
}

// --- The step over the game ---
/** What the card over the game has to show, as src/main.js picks it: { step } its title and `n` of `of` where it is counted, with `lent` an answer of Help that only borrows the card, with `job` what the game tracks, with `own` a way, a run or a job that is followed, whatever Guide me says; else the step of Guide me, with `on` and `asked`. */
export async function inHand(view) {
  const [{ on, asked, step }, follows, lent, job] = await Promise.all(['coach', 'followed', 'lent', 'tracked'].map((name) => view.call(name))); const own = lent ?? job ?? (follows?.kind === 'path' ? null : follows);
  return own ? { own: true, lent: !!lent, job: !lent && !!job, step: own.step.title, n: lent || job ? null : own.n, of: own.of } : { own: false, lent: false, on, asked, step: step?.title ?? null, n: step?.n ?? null, of: step?.of ?? null };
}
/** Why the card over the game would stay empty, and the button that ends it. null when there is a step to show. */
export function noStep(view, { own, on, asked, step }) {
  if (own) return null;
  if (!asked) return { is: 'new', words: 'There is no step yet', line: 'Answer the questions under Guide me, and the first one comes.', button: { sign: 'step', words: 'Open Guide me', go: ['guide', {}] } };
  if (!on) return { is: 'off', words: 'The guide is off, so there is no step', button: { sign: 'step', words: 'Turn on Guide me', go: () => view.guide(true) } };
  if (!step) return { is: 'done', words: 'You have done every step, so there is none left to show', button: { sign: 'step', words: 'Look at the steps again', go: ['guide', { tab: 'path' }] } };
  return null;
}
export const CORNERS = { 'top-left': 'top left', 'top-right': 'top right', 'bottom-left': 'bottom left', 'bottom-right': 'bottom right' };

// --- The panel over the game, drawn into a page ---
export const EXAMPLE = 'BR-2 Shotgun'; // the thing it is shown with: its name fits into a line, and shops buy it
const BLANK = { id: '', kind: 'item', name: EXAMPLE, line: 'Personal weapon', illegal: false, sell: [], offers: [], sells: 0, usualSell: null, here: null, buy: null, piece: null, rent: null, profit: null, glance: [], stats: [], risks: [], notes: [], more: false }; // without prices it says so itself
/** What the real panel gets for the example, null as long as the lists are missing: card() of the service says it, so this is the price the panel, the search and the page of the thing say. */
export async function example(view) {
  const [hit] = await view.call('search', EXAMPLE, { limit: 1, sell: true }); if (hit?.name !== EXAMPLE) return null;
  const card = await view.call('card', hit.id); if (!card) return null; const { total, ...buy } = card.buy ?? {}; return { ...card, buy: card.buy && buy }; // total counts the age of the report by the second: with it the panel would be drawn anew at every news
}
/** The panel as it is set now, on a dark picture, as large as over the game. least: no smaller than that in a low place, where only its upper part shows then. */
export function shown(view, d, least = 0) {
  const s = view.settings; const hint = s.hover && d.hover.keys.scan !== false ? said(s.keys.scan) : null;
  return hoverPanel({ scene: 'cockpit', least, card: d.example ?? BLANK, look: s.look, letters: { small: 14 / 16, normal: 1, large: 19 / 16 }[s.panelLetters], hint, full: s.panelMore, ear: `The panel over the game with ${EXAMPLE} as the example`, key: `the panel ${s.look} ${s.panelLetters} ${s.panelMore}` });
}

// --- The parts ---
/** The keys in the order they stand in, and what each does. */
export const KEYS = {
  scan: 'Show the panel now, for what you point at or look at', hover: 'Turn the panel on or off', window: 'Bring this window to the front, or put it away again',
  page: 'Read ranks, finished jobs and money off the page open in the game', step: 'Tick off the step you are at', back: 'Go one step back', strip: 'Show that step over the game, or hide it', move: 'Move that step to another place', swap: 'Take the better loop that the step names',
};
/** The keys the helper comes with, as in src/settings.js. */
export const CAME = { scan: 'Control+Alt+K', hover: 'Control+Alt+J', window: 'Control+Alt+H', page: 'Control+Alt+R', step: 'Control+Alt+N', back: 'Control+Alt+B', strip: 'Control+Alt+G', move: 'Control+Alt+M', swap: 'Control+Alt+L' };
export const taken = ({ hover }) => Object.keys(KEYS).filter((k) => hover.keys[k] === false);
/** One key with "Change". While it waits the helper lets go of its own keys, or they would never arrive here. Keys that another row has change places with these, or one of the two would stop working. */
export function keyRow(view, d, name, more = {}) {
  const now = view.settings.keys;
  const pick = async (combo) => {
    const other = Object.keys(KEYS).find((k) => k !== name && now[k] === combo); if (combo === now[name]) return;
    await view.call('setSettings', { keys: { [name]: combo, ...(other && { [other]: now[name] }) } }); view.again();
    tell(view, 'keys', other ? `"${KEYS[other]}" had these keys. It has ${said(now[name])} now.` : null);
  };
  return keyField({ words: KEYS[name], key: `key ${name}`, value: now[name], taken: d.hover.keys[name] === false && 'taken', onvalue: pick, onwait: (on) => view.call('pickKeys', on), ...more });
}
const PARTS = [
  ['panel', 'Hover panel', 'over', (s, { hover }) => (hover.state === 'stopped' ? 'stopped' : !s.hover ? 'switched off' : hover.keys.scan === false ? 'on' : `${said(s.keys.scan)} shows it`)],
  ['game', 'Connect to the game', 'plug', (s, { game }) => lineOf(game).row],
  ['step', 'Step over the game', 'step', (s) => `${s.stripAt ? 'where you put it' : CORNERS[s.stripCorner]}${s.strip ? '' : ', switched off'}`],
  ['keys', 'Keys of the helper', 'keyboard', (s, d) => { const bad = taken(d); return bad.length > 1 ? `${few(bad.length)} don't work` : bad.length ? `${said(s.keys[bad[0]])} doesn't work` : 'all eight work'; }],
  ['window', 'This window', 'window', (s, d, view) => `letters ${percent(sizeOf(view))}`],
  ['auto', 'What updates by itself', 'again', (s, { game }) => (game.on ? 'lists and what the game tells' : 'lists, more with the game')],
  ['data', 'Where the data comes from', 'globe', (s, { sources, versions }) => (here(sources) < sources.length ? `${num(here(sources))} of ${plural(sources.length, 'list')} are here` : `game data from ${patchOf(versions)}`)],
  ['share', 'Share prices with UEX', 'coin', (s, { saved }) => { const is = saved.find((r) => r.kind === 'share'); return is?.half ? 'one code is missing' : is?.count ? 'your codes are saved' : 'not set up'; }],
  ['saved', 'What is saved', 'folder', (s, { saved }) => `${bytes(saved.reduce((sum, r) => sum + (r.bytes ?? 0), 0))} in one folder`],
];
const to = (part) => (part ? ['settings', { tab: part[0] }] : null);
/** The names, each with what it stands at now: most questions are answered without opening one. */
export const parts = (view, d, open = null) => rows({ about: 'Settings', key: 'settings', open, rows: PARTS.map((p) => ({ id: p[0], name: p[1], line: p[3](view.settings, d, view), go: to(p) })) });
/** What stands behind each part: a picture of what it is about, with calm ground on the side of the large line. */
export const BEHIND = { panel: 'cockpit', game: 'relay', step: 'cockpit', keys: 'cockpit', window: 'platforms', auto: 'relay', data: 'relay', share: 'city-night', saved: 'space' };
/** The left side of an open part, and in one column the way back to all of them and to the part before and after. */
export function beside(view, d, id) {
  const i = PARTS.findIndex((p) => p[0] === id);
  return { scene: BEHIND[id], left: [() => parts(view, d, id)], lists: { open: id, back: { words: 'All settings', go: ['settings', {}], previous: to(PARTS[i - 1]), next: to(PARTS[i + 1]) } } };
}

// --- What the search field finds on these pages: the parts, and every switch by its name and by what a player calls it ---
const NAMES = [
  ['panel', 'Hover panel', 'overlay price panel point at mouse'], ['panel', 'Show the panel by itself', 'hover panel on off'], ['panel', 'Recognize job names too', 'missions contracts'], ['panel', 'Also open it in this window', 'follow'],
  ['panel', 'How the panel looks', 'look slim strip price card drawing design'], ['panel', 'Letters of the panel', 'text size font bigger'], ['panel', 'Where the panel stands', 'corner beside'], ['panel', 'What it read last', 'recognized screen reader'],
  ['game', 'Connect to the game', 'passphrase telemetry listen'], ['game', 'Listen to the game', 'connection telemetry on off test server ptu'], ['game', 'Open the page of a job when I start to track it', 'contract mission'], ['game', 'Tell me over the game when a job is about to run out', 'time timer contract mission'], ['game', 'Forget the passphrase', 'password delete'],
  ['step', 'Step over the game', 'card strip guide overlay corner'], ['step', 'Suggest what to do when I track no job', 'idea ideas now bored'], ['step', 'Read each new step aloud', 'voice speak sound'], ['step', 'Show help over the game when I am down', 'dead unconscious hurt'],
  ['keys', 'Keys of the helper', 'shortcuts hotkeys keyboard'], ...Object.values(KEYS).map((words) => ['keys', words, 'key shortcut hotkey']),
  ['window', 'This window', 'look'], ['window', 'Letter size', 'text size font bigger larger zoom scale letters'], ['window', 'Your own picture behind the pages', 'background wallpaper screenshot'], ['window', 'Keep this window on top of other windows', 'always on top'],
  ['auto', 'What updates by itself', 'automatic auto update refresh last updated'],
  ['data', 'Where the data comes from', 'sources sites prices update refresh old version patch'], ['data', 'Get everything again', 'refresh update reload'], ['data', 'Thanks to', 'credits uex cstone wiki'],
  ['panel', 'Note prices I see at a cargo kiosk', 'read terminal report shop'], ['share', 'Share prices with UEX', 'report send key datarunner'], ['share', 'Forget the codes for UEX', 'delete remove'],
  ['saved', 'What is saved', 'data folder files backup'], ['saved', 'Delete your notes', 'erase remove goals ranks timers'], ['saved', 'Set everything back to how it came', 'reset default'], ['saved', 'Take the helper off this PC', 'uninstall remove delete'],
  [null, 'Legal only', 'illegal outlaw contraband smuggling stolen'],
];
export const named = (text) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return NAMES.filter(([, name, more]) => words.every((w) => `${name} ${more}`.toLowerCase().includes(w))).map(([tab, name]) => { const part = PARTS.find((p) => p[0] === tab); return { name, sign: part?.[2] ?? 'shield', line: part && part[1] !== name ? part[1] : 'Settings', address: ['settings', tab ? { tab } : {}] }; }); };
export const find = (text) => { const found = named(text); return found.length ? found : { rows: [], none: 'No setting is called that.' }; };
