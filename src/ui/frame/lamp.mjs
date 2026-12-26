// The lamp in the bar: one word on everything that touches the game, the most important first, and the small window with the three switches behind it. Owner: builder "frame".
import { h, set } from '../parts/base.mjs';
import { button, link, toggle } from '../parts/press.mjs';
import { note, withKeys } from '../parts/words.mjs';
import { hang } from './ask.mjs';
import { call, go } from './nav.mjs';

const LIT = { playing: 'Connected to the game', menu: 'Connected, main menu', loading: 'Connected, loading', soon: 'Connected, almost there', other: 'Connected, not in the universe' };
const NEEDS = ['key', 'wrong', 'unset'];
const SILENT = { away: 'Game not answering', asleep: 'Game not answering', odd: 'Answer not understood' };
/** The line under the first switch. What the game needs, or why it is silent, says game() itself. */
const LINES = { playing: 'You are playing. Money, CrimeStat, place, ship and job fill in by themselves.', menu: 'The game is in its main menu.', loading: 'The game is loading.', soon: "The server hasn't sent your character yet.", other: "You aren't in the persistent universe, so nothing is filled in.", off: 'The game can tell the helper your money, place and job.' };
/** What is switched off says what is lost by it, in the words of the first page of Settings. */
const LOST = { game: 'Money, place and job stay as they were last.', hover: (key) => (key ? withKeys(`The panel comes only when you press ${key}.`) : 'The panel no longer comes by itself. Pick a key for it in Settings.'), strip: 'Your next step is shown only in this window.' };
const stopped = (hover) => !!hover?.on && hover.state === 'stopped';

/**
 * What the lamp says: { tone: 'good' lit, 'off' an open ring, 'care' the sign with "!"; sign, beside: a second sign, words, short: one word for a narrow bar }.
 * game: game(), hover: hoverStatus(). First what the player has to do, then what stands still, then what is quiet; and that says too when the panel is switched off, because then pointing at things brings nothing.
 */
export function lampOf({ game = null, hover = null }) {
  const state = game?.state ?? 'off'; const lit = state in LIT; const short = lit ? 'Connected' : 'Not connected'; const quiet = lit ? 'good' : 'off';
  if (NEEDS.includes(state)) return { tone: 'care', sign: 'warn', words: 'Game needs you', short };
  if (stopped(hover)) return { tone: 'care', sign: 'warn', words: 'Hover panel stopped', short };
  if (SILENT[state]) return { tone: 'off', words: SILENT[state], short };
  if (hover && !hover.on) return { tone: quiet, beside: 'nopanel', words: `${short}, hover panel off`, short };
  return { tone: quiet, words: LIT[state] ?? (state === 'calling' ? 'Looking for the game' : 'Not connected to the game'), short };
}
/** The one button beside the switches, for what the lamp says: { words, does: 'paste' | 'panel' | 'try' | 'connect' }, or null. */
export function wayOn({ game = null, hover = null }) {
  const state = game?.state ?? 'off'; if (NEEDS.includes(state)) return { words: 'Paste the passphrase', does: 'paste' }; if (stopped(hover)) return { words: 'Start it again', does: 'panel' };
  return SILENT[state] ? { words: 'Try again', does: 'try' } : state === 'off' ? { words: 'Connect to the game', does: 'connect' } : null;
}

let open = null; let knows = () => ({ settings: {} });
/** app.mjs tells here how to ask for what is known: () => ({ game, hover, settings }). */
export const hears = (fn) => { knows = fn; };
/** Something of it changed: the open window shows it. */
export const news = () => open?.();
/** Opens the small window "What touches the game" at the lamp. */
export function touches(at) {
  const box = h('div.touching'); let said = null; let win = null; const shut = (to) => { win.close(); go(to); }; const settingsOf = ['settings', { tab: 'game' }]; const keyOf = (hover, s) => (hover?.keys?.scan && s.keys?.scan ? `[${s.keys.scan.replace('Control', 'Ctrl').replaceAll('+', ' + ')}]` : null);
  const renew = () => {
    const { game, hover, settings: s } = knows(); const state = game?.state ?? 'off'; const text = JSON.stringify([state, game?.on, game?.key, game?.says, hover?.on, hover?.state, hover?.message, hover?.keys?.scan, s.keys?.scan, s.strip]); if (text === said) return; said = text; // the game speaks every second
    const way = wayOn({ game, hover }); const act = way && button({ words: way.words, key: 'the way on', go: { paste: () => shut(settingsOf), connect: () => (game?.key ? call('setSettings', { game: true }) : shut(settingsOf)), try: () => call('gameRetry'), panel: () => call('restartHover') }[way.does] }); const panel = way?.does === 'panel';
    const turn = (words, on, line, name) => toggle({ words, on, line, key: `turn ${name}`, state: on ? 'On' : 'Off', onturn: (next) => call('setSettings', { [name]: next }) });
    set(box, h('h2.t22', { tabindex: '-1', autofocus: true }, 'What touches the game'),
      h('div.touch', turn('Listen to the game', !!game?.on, state === 'off' && game?.key ? LOST.game : LINES[state] ?? game?.says ?? LINES.off, 'game'), !panel && act),
      h('div.touch', turn('Hover panel', !!hover?.on, hover?.on ? ['Point at a thing in the game and see what it is worth. ', keyOf(hover, s) ? withKeys(`${keyOf(hover, s)} shows it at once.`) : 'Pick a key for it in Settings.'] : LOST.hover(keyOf(hover, s)), 'hover'),
        stopped(hover) ? note({ sign: 'warn', tone: 'care', words: hover.message || 'It stopped by itself.' }) : hover?.on && hover.message ? note({ words: hover.message }) : null, panel && act),
      h('div.touch', turn('Step over the game', !!s.strip, s.strip ? 'Shows your next step in a corner of the game.' : LOST.strip, 'strip')),
      h('p.quiet', 'It only listens and looks. It never presses anything for you.'), link({ words: 'All of it in Settings', sign: null, go: () => shut(['settings', {}]) }));
  };
  renew(); win = hang({ at, ear: 'What touches the game', content: box, onclose() { if (open === renew) open = null; } }); if (win) open = renew; return win;
}
