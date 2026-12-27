// The step over the game: where does my next step stand, and when? A drawn screen with its four corners, the switches, its two keys.
import { answer, button, card, corners, h, info, main, note, start, toggle } from '../parts/index.mjs';
import { ask, beside, CORNERS, inHand, keyRow, noStep, same, tell } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'Step over the game';
export const live = same;
export async function load(view) { const [d, hand] = await Promise.all([ask(view), inHand(view)]); return { ...d, hand }; }

const COMES = 'It appears as soon as you are in the game.';
export function draw(view, d) {
  const { hand } = d; const s = view.settings; const save = (patch) => view.call('setSettings', patch); const none = noStep(view, hand); const where = s.stripAt ? null : CORNERS[s.stripCorner]; const stands = where ? `at the ${where} of the game` : 'where you put it';
  const turn = async (strip) => { await save({ strip }); tell(view, 'strip', strip && !none ? COMES : null); };
  // Without answers or without a step left there is nothing to switch on. When Guide me is off as well, one press turns on both: what the page promises comes then.
  // An answer of Help only borrows the card and stands there whatever the switch says.
  const is = none && none.is !== 'off' ? none : !s.strip && !hand.lent && !hand.job ? { words: 'The step over the game is off', line: hand.step && `It would say now: ${hand.step}`, also: none && 'Guide me is off too. This turns on both.', button: { sign: 'over', words: 'Turn it on', go: async () => { if (none) await view.guide(true); await save({ strip: true }); tell(view, 'strip', COMES); } } }
    : none ?? { words: `The step stands ${stands}`, line: hand.lent ? `It shows an answer of Help now: ${hand.step}` : hand.job ? `It shows the job you track now: ${hand.step}` : `It says now: ${hand.step}`, button: { sign: 'eye', words: 'Show it once', go: () => view.call('showPanel', { step: true }) } };
  return {
    ...beside(view, d, 'step'), fill: true,
    right: [() => answer({ at: 'scene', level: 1, words: is.words, lines: [is.line, is.also] }), () => is.button && main(is.button)],
    cards: [
      () => card({ title: 'Where it stands', parts: [
        h('div', h('p', 'Bottom left hides the least.'), h('p.quiet', 'It comes and goes with the game. ', info({ about: 'the corners', title: where ? `${start(where)} of the game` : 'Where you put it', lines: ['It takes the mouse only while you move it.', 'If this window covers the corner, the step waits until you are back in the game.', 'The game shows its map at the top left, your contract at the top right, food, water and health at the bottom left and your ammunition at the bottom right.'] }))),
        button({ sign: 'over', words: 'Move it by hand', go: () => view.call('moveStrip') }),
      ], side: [corners({ about: 'The corner of the step', value: where, taken: s.panelCorner ? { [CORNERS[s.panelCorner]]: 'The hover panel stands there' } : {}, onpick: (at) => save({ stripCorner: at.replace(' ', '-') }) })] }),
      () => card({ title: 'What it does', parts: [
        toggle({ words: 'Show it over the game', on: s.strip, onturn: turn }),
        toggle({ words: 'Show what to do in each job I track', on: s.jobCard, onturn: (jobCard) => save({ jobCard }) }),
        toggle({ words: 'Suggest what to do when I track no job', on: s.nowCard, onturn: (nowCard) => save({ nowCard }) }),
        toggle({ words: 'Show it in streams and recordings', on: s.inStream, onturn: (inStream) => save({ inStream }) }),
        view.speaks !== false && toggle({ words: 'Read each new step aloud', on: s.speak, onturn: (speak) => save({ speak }) }),
        toggle({ words: 'Show help over the game when I am down', on: s.showHelp, onturn: (showHelp) => save({ showHelp }) }),
        h('div', keyRow(view, d, 'step', { words: 'Tick off the step' }), keyRow(view, d, 'back', { words: 'Go one step back' }), keyRow(view, d, 'strip', { words: 'Show or hide the step' }), keyRow(view, d, 'move', { words: 'Move the step' })),
      ] }),
      () => note({ sign: 'window', words: 'Run the game in borderless window mode, or Windows draws nothing over it. For a stream, share your whole screen: the window of the game alone doesn\'t have the step in it.' }),
    ],
  };
}
