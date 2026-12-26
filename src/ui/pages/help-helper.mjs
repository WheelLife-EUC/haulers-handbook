// What does this helper do with my game? It looks, it listens, it asks the web, each with whether it is on, and what it never does. Behind the four questions beside it stands what one wants to know before one trusts a number.
// Every sentence here is checked against the program in test/pages-help.test.js: how often each list is fetched, that nothing sends keys to the game, and that nothing is said to be on that is off.
import { and, answer, card, main, note, ownKeys, pick, picture, rows, tag, texts, withKeys } from '../parts/index.mjs';
import { OFTEN } from './shared-help.mjs';

const SWITCHES = ['settings', {}]; const PANEL = ['settings', { tab: 'panel' }]; const GAME = ['settings', { tab: 'game' }]; const DATA = ['settings', { tab: 'data' }];
const SITES = { uex: 'the price site', cstone: 'the shop site', wiki: 'the wiki', github: 'the game file site' };

export const title = 'About the helper';
export async function load(view) {
  const [hover, game, sources, own] = await Promise.all([view.call('hoverStatus'), view.call('game'), view.call('sources'), view.call('update').catch(() => null)]);
  return { own: own?.home ? own : null, looks: hover.state === 'stopped' ? 'stopped' : hover.on, on: game.on, state: game.state, offline: sources.some((s) => s.offline), down: Object.keys(SITES).filter((host) => { const lists = sources.filter((s) => s.host === host); return lists.length > 0 && lists.every((s) => s.error); }) };
}
export const live = (game, view, d) => game.on === d.on && game.state === d.state;

const VIEWS = { does, age, worked, allowed, wrong };
export function draw(view, d) {
  const show = Object.hasOwn(VIEWS, view.params.show) ? view.params.show : 'does'; const { large, button, cards } = VIEWS[show](view, d); const go = (id) => view.set({ show: id === 'does' ? null : id });
  const doors = [['does', 'What it does', 'eye'], ['age', 'How old can the data be?', 'clock'], ['worked', 'What is worked out?', 'about'], ['allowed', 'Is this allowed?', 'question'], ['wrong', 'The helper acts up', 'warn']];
  const narrow = view.form === 'narrow'; const fan = () => ['does', 'allowed'].includes(show) && note({ words: 'Unofficial fan tool.', line: 'Not endorsed or supported by Roberts Space Industries or Cloud Imperium Games.' });
  return {
    scene: 'platforms', about: { about: 'what the helper knows', title: 'Where it knows things from', lines: ["Prices come from players, the rest from the wiki, a shop site and the game's own files.", 'Each list stands in Settings with its site and its age.'], link: { words: 'Where the data comes from', go: DATA } },
    head: [() => answer(large)],
    left: [
      () => main(button),
      () => (narrow ? pick({ about: 'About the helper', key: 'show', value: show, rows: doors.map(([value, words]) => ({ value, words })), onpick: go }) : rows({ about: 'About the helper', key: 'show', look: 'one', open: show, rows: doors.map(([id, name, sign]) => ({ id, name, sign, go: () => go(id) })) })),
      ...(narrow ? [] : [fan]),
    ],
    cards, foot: narrow ? [fan] : [],
  };
}

/** How the line to the game is, in the words of Settings. */
const LINE = { playing: 'On', menu: 'On', loading: 'On', soon: 'On', other: 'On', key: 'On, no passphrase', unset: 'On, no passphrase', wrong: 'On, no passphrase' };

function does(view, d) {
  const pic = (name) => view.form === 'tall' && picture({ name }); const down = d.down.map((host) => SITES[host]);
  const [looks, look] = d.looks === 'stopped' ? [tag('Stopped', { tone: 'care' }), 'At nothing right now, its reader is not running.'] : d.looks ? [tag('On', { tone: 'good' }), 'At the picture on your screen, where you point or look, while the game is in front.'] : [tag('Off'), 'At your screen only when you press one of its keys.'];
  return {
    large: { words: 'It looks and listens', rest: 'It never touches your game.' }, button: { words: 'Show me the switches', sign: 'gear', go: SWITCHES },
    cards: [
      () => card({ key: 'looks', title: 'It looks', tag: looks, go: PANEL, line: [look, 'The picture stays on your PC.'], side: pic('cockpit') }),
      () => card({ key: 'listens', title: 'It listens', tag: d.on ? tag(LINE[d.state] ?? 'On, no answer', { tone: LINE[d.state] === 'On' ? 'good' : 'care' }) : tag('Off'), go: GAME, side: pic('relay'),
        line: d.on ? ['To what the game tells, such as your money, CrimeStat, place, tracked job and the ship you fly.', "The game doesn't tell your ranks, finished jobs, blueprints or the ships you own."] : 'To nothing right now. The game could tell it your money, place and job.',
        link: LINE[d.state] === 'On' || d.state === 'calling' ? { words: 'Tell the helper', sign: 'write', go: ['progress', { tab: 'you' }] } : { words: 'Connect to the game', sign: 'plug', go: GAME } }),
      () => card({ key: 'asks', title: 'It asks the web', go: DATA, line: [d.own ? 'For prices, ships, jobs, guides and new versions of itself.' : 'For prices, ships, jobs and guides.', 'It sends nothing about you.'], side: pic('freight'),
        facts: (d.offline || down.length > 0) && [{ sign: 'warn', tone: 'care', words: d.offline ? 'No internet. You see what was saved.' : down.length === Object.keys(SITES).length ? 'No site is answering right now.' : `${and(down).replace(/^./, (c) => c.toUpperCase())} ${down.length > 1 ? "aren't" : "isn't"} answering right now.` }] }),
      () => card({ key: 'never', title: 'It never', parts: texts(['presses a key or moves the mouse for you', "reads the game's memory or files", 'tells the game to do anything'], { kind: 'crosses' }) }),
    ],
  };
}

function age() {
  return {
    large: { words: 'Prices are at most a day old, plus the age of the report', rest: 'Players report them, so look at the age before a long trip.' }, button: { words: 'See how old mine are', sign: 'clock', go: DATA },
    cards: [
      () => card({ key: 'every', title: 'How often the helper asks', parts: rows({ about: 'How often the helper asks', key: 'every', look: 'tall', rows: OFTEN.map(([name, often]) => ({ id: name, name, number: often })) }) }),
      () => card({ key: 'when', facts: [{ sign: 'clock', words: 'It looks for news when it starts and every half hour' }, { sign: 'again', words: 'A new version of the game on the wiki? Then everything from there comes anew' }, { sign: 'book', words: 'A guide or a picture comes only when you open it' }] }),
    ],
  };
}

function worked() {
  return {
    large: { words: 'Flight times and most pay are worked out', rest: 'A ~ in front of a number means that it can be off.' }, button: { words: 'Where the data comes from', sign: 'globe', go: DATA },
    cards: [() => card({ key: 'worked', parts: rows({ about: 'What is worked out', key: 'worked', look: 'tall', rows: [
      { id: 'flight', sign: 'route', name: 'Flight times', line: ["From the game's map and what players measured.", 'Take-off, landing and the tunnel between two systems come on top.'] },
      { id: 'pay', sign: 'coin', name: 'Pay of a job', line: ['The way the game does it. For hauling it can be half or double.', 'The contract in the game shows the exact pay.'] },
      { id: 'finds', sign: 'plant', name: 'Single gems, plants and gifts', line: 'By their size in the game files. Nobody has confirmed it.' },
      { id: 'gun', sign: 'gun', name: 'Damage of a gun', line: 'Before armor, and only up to the distance that stands beside it.' },
    ] }) })],
  };
}

function allowed() {
  return {
    large: { words: 'Listening yes, about the panel there is no official word', rest: 'Using the panel is your own choice.' }, button: { words: 'Show me the switches', sign: 'gear', go: SWITCHES },
    cards: [
      () => card({ key: 'line', title: 'The listening', line: 'Since patch 5.0 the game itself can tell programs on this PC what is going on. It only does that if you allow it in its options.', link: { words: 'Connect to the game', sign: 'plug', go: GAME } }),
      () => card({ key: 'panel', title: 'The panel', line: 'We know of no official word from the makers of the game on whether tools like this are allowed.', link: { words: 'The hover panel', sign: 'over', go: PANEL } }),
    ],
  };
}

function wrong(view, d) {
  const press = ownKeys(view.settings.keys.scan, { caps: true });
  return {
    large: { words: 'Settings says what is wrong', rest: 'The first thing to repair stands at the top, with its button.' }, button: { words: 'Does everything work?', sign: 'gear', go: SWITCHES },
    cards: [() => card({ key: 'wrong', parts: rows({ about: 'What can go wrong', key: 'wrong', look: 'tall', rows: [
      { id: 'panel', sign: 'over', name: "The panel doesn't appear", line: [withKeys(`Run the game in borderless window mode, point at a name and press ${press}.`)], go: PANEL }, { id: 'game', sign: 'plug', name: "The game isn't answering", line: 'Is it running? "Game Telemetry" in its options must be set to Yes.', go: GAME },
      { id: 'keys', sign: 'keyboard', name: 'A key does nothing', line: 'Another program may use it. Pick another.', go: ['settings', { tab: 'keys' }] }, { id: 'data', sign: 'coin', name: 'A price or a fact is off', line: 'Get everything again. If it is still off, the site it comes from has it wrong.', go: DATA },
      { id: 'saved', sign: 'bin', name: 'The helper shows nonsense', line: 'Delete the lists. They come back by themselves.', go: ['settings', { tab: 'saved' }] },
      ...(d.own ? [{ id: 'report', sign: 'write', name: 'Something else is wrong', line: ['Tell the makers of this helper. Everybody can read it there, so leave out names and passphrases.', `You have version ${d.own.version}.`], go: () => view.call('openLink', `${d.own.home}/issues`) }] : []),
    ] }) })],
  };
}
