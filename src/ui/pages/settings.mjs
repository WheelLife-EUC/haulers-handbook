// Settings, the first page: does everything work? The one thing that is wrong with the button that repairs it, the four large switches, and the parts with what each stands at.
import { answer, buttons, h, main, picture, tiles, toggle } from '../parts/index.mjs';
import { ask, example, getter, inHand, lineOf, noStep, parts, pricesOf, said, same, shown, taken, tell, trouble } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'Does everything work?';
export const every = 60; // the age of the prices
export const live = same;

export async function load(view) { const [d, hand, card] = await Promise.all([ask(view, true), inHand(view), example(view)]); return { ...d, hand, example: card }; }

/** The one thing that counts now, the first that is true: what is wrong and the button that repairs it, else that everything works. */
function now(view, d) {
  const { hover, game, sources, saved } = d; const s = view.settings; const line = lineOf(game); const [key] = taken(d); const stuck = saved.find((r) => r.stuck); const undone = trouble(sources); const old = pricesOf(sources);
  const fresh = () => getter(view, sources, 'Get new prices'); const again = { words: 'Try again', sign: 'again', go: async () => { await view.call('gameRetry'); } };
  if (stuck) return { words: `Your ${stuck.kind === 'settings' ? 'settings' : 'notes'} can't be saved`, line: `${stuck.stuck} What you change now is lost when the helper closes.`, main: () => main({ sign: 'again', words: 'Try again', go: () => view.again() }) };
  if (hover.state === 'stopped') return { words: 'The hover panel stopped', line: (hover.message || "The screen reader isn't running.").replace(' You can start it again in Settings.', ''), main: () => main({ sign: 'again', words: 'Start it again', go: async () => { await view.call('restartHover'); view.again(); } }) };
  if (['key', 'wrong', 'unset'].includes(line.is)) return { words: 'The game needs its passphrase', line: game.says.replace(/(?<=\.) .*$/, ''), main: () => main({ sign: 'key', words: 'Paste the passphrase', go: ['settings', { tab: 'game' }] }) };
  if (key) return { words: `${said(s.keys[key])} doesn't work`, line: 'Another program already uses these keys, or they are not allowed.', main: () => main({ sign: 'keyboard', words: 'Pick another key', go: ['settings', { tab: 'keys' }] }) };
  if (!d.hasData && sources.some((x) => x.loading)) return { words: 'The helper is getting its data', line: 'The panel, the game and all switches work already.' };
  if (undone) return { words: undone.words, line: undone.line, main: () => getter(view, sources, 'Try now') };
  if (line.is === 'never' && !s.gameAsked) return { words: 'One thing is left: connect the game', line: 'The game can tell the helper your money, place and job. You set it up once.', main: () => main({ sign: 'plug', words: 'Connect to the game', go: ['settings', { tab: 'game' }] }), second: { words: 'No thanks', go: () => view.call('setSettings', { gameAsked: true }) } };
  if (game.on && line.is !== 'talks') return { words: 'Everything is ready', line: game.says, main: fresh, second: line.is === 'calling' ? null : again };
  const panel = !s.hover ? 'The panel is switched off' : hover.state === 'watching' ? 'The panel is ready' : 'The panel is starting'; const talks = { talks: 'the game is connected', off: 'listening to the game is switched off', never: 'the game is not connected' }[line.is];
  return { words: 'Everything works', line: `${panel}, ${talks}, and ${old ? `your prices are ${old}` : 'there are no prices yet'}.`, main: fresh };
}

export function draw(view, d) {
  const { hover, game, hand } = d; const s = view.settings; const line = lineOf(game); const none = noStep(view, hand); const is = now(view, d);
  const turn = (patch, words) => async () => { await view.call('setSettings', patch); tell(view, Object.keys(patch)[0], words || null); };
  const list = () => parts(view, d); const narrow = view.form === 'narrow'; // in one column the switches stand before the parts, without their pictures
  // A switch that is off says in the same place what is lost by it.
  const tile = (words, on, line, onturn, side, state = on ? 'On' : 'Off') => toggle({ look: 'tile', words, line, on, state, onturn, picture: narrow ? null : side() });
  const switches = [
    () => tile('Hover panel', s.hover, s.hover ? 'Point at a thing in the game and see what it is worth.' : hover.keys.scan === false ? 'The panel no longer comes by itself.' : `The panel comes only when you press ${said(s.keys.scan)}.`,
      (on) => turn({ hover: on })(), () => shown(view, d, 0.75), hover.state === 'stopped' ? 'Stopped' : s.hover ? 'On' : 'Off'),
    () => tile('Listen to the game', game.on, game.on || !game.key ? 'Money, CrimeStat, place, ship and job fill in by themselves.' : 'Money, place and job stay as they were last.',
      (on) => (on && !game.key ? view.go(['settings', { tab: 'game' }]) : turn({ game: on })()), () => picture({ name: 'relay', at: '50% 36%' }), line.turned),
    () => tile('Step over the game', s.strip, s.strip && none ? `${none.words}.` : s.strip || none ? 'Shows your next step in a corner of the game.' : 'Your next step is shown only in this window.',
      (on) => turn({ strip: on }, on && !none && 'It appears as soon as you are in the game.')(), () => picture({ name: 'hangar', at: '48% 28%', plate: hand.step && !(s.strip && none) && { number: hand.n == null ? null : `Step ${hand.n} of ${hand.of}`, words: hand.step } })),
    () => tile('Legal only', s.legalOnly, s.legalOnly ? 'Leaves out outlaw jobs, banned goods and buyers of stolen cargo.' : 'Outlaw jobs, banned goods and buyers of stolen cargo are shown and marked.',
      (on) => turn({ legalOnly: on }, !on && 'Guards may fine you for them.')(), () => picture({ name: 'lights', at: '46% 12%' })),
  ];
  const marked = () => toggle({ words: 'Leave out places I marked', key: 'leave out', line: s.avoidMarked ? 'Runs that stop where you were attacked are not listed.' : 'Runs that stop where you were attacked only warn.', on: s.avoidMarked, onturn: (on) => turn({ avoidMarked: on })() });
  const never = () => h('p.quiet', { key: 'never' }, 'It only listens and looks. It never presses anything for you.');
  return {
    scene: 'space', fill: !narrow, // the four switches take the whole width and the height that is left
    head: [() => answer({ words: is.words, rest: is.line })],
    left: [is.main, () => is.second && buttons([is.second]), !narrow && list],
    right: narrow ? switches : [],
    third: narrow ? [list] : [],
    cards: narrow ? [marked, never] : [() => tiles(switches.map((draw) => draw()), { across: 2, about: 'Switches', key: 'switches' }), marked, never],
  };
}
