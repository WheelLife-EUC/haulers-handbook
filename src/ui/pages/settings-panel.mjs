// The hover panel: does it come when I want it, and can I read it? The panel itself as it is set now, drawn into the page, with the choices for its look beside it; its two keys; its switches.
import { answer, card, corners, fold, h, howOld, main, note, pick, rows, texts, toggle } from '../parts/index.mjs';
import { ask, beside, CORNERS, example, keyRow, said, same, shown } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'Hover panel';
export const every = 60; // "Read 3 min ago"
export const live = same;

export async function load(view) {
  const [d, { last }, card] = await Promise.all([ask(view), view.call('hoverStatus'), example(view)]);
  return { ...d, last: last && { at: last.at, name: last.name, lines: last.lines }, example: card };
}

const LOOKS = [['slim', 'Slim strip', 'Covers the least.'], ['price', 'Price card', 'Medium size, the price first.'], ['drawing', 'Card with a drawing', 'Shows and covers the most.']];
const HOW = ['It only looks at the picture on your screen. It never presses anything for you.', 'Rest the mouse on an item, cargo, a ship or a job in the game for half a second. While you walk around, look straight at an item instead.', 'Your key brings the panel at once, for 12 seconds, even if it is switched off here. Press it again to put the panel away.', 'When the helper is connected to the game, the place you are in comes from the game.', "It never opens the game, its memory or its files. It doesn't appear in your own screenshots and recordings.", 'For the hover panel we know of no official word from the makers of the game on whether tools like this are allowed. Using it is your own choice.'];

export function draw(view, d) {
  const { hover, last } = d; const s = view.settings; const key = hover.keys.scan === false ? null : said(s.keys.scan);
  const save = (patch) => view.call('setSettings', patch); const choice = (name, value, all, patch) => ({ id: name, name, button: pick({ about: name, value, rows: all.map(([v, words]) => ({ value: v, words })), onpick: (v) => save(patch(v)) }) });
  const is = hover.state === 'stopped' ? { words: 'The hover panel stopped', line: (hover.message || "The screen reader isn't running.").replace(' You can start it again in Settings.', ''), main: { sign: 'again', words: 'Start it again', go: async () => { await view.call('restartHover'); view.again(); } } }
    : !s.hover ? { words: key ? `The panel comes only when you press ${key}` : 'The hover panel is switched off', main: { sign: 'over', words: 'Turn it on', go: () => save({ hover: true }) } }
      : { words: 'Point at a thing, and the panel says what it is worth', line: { starting: 'Starting…', restarting: 'It stopped and is starting again.' }[hover.state] ?? null, main: { sign: 'eye', words: 'Show it once', go: () => view.call('showPanel', { id: d.example?.id ?? null }) } };
  const coming = d.sources.find((x) => x.name === 'uexCommodityPrices'); const inCorner = !!s.panelCorner;
  return {
    ...beside(view, d, 'panel'), fill: true, // the panel is drawn as large as over the game and needs the whole width
    right: [() => answer({ at: 'scene', level: 1, words: is.words, lines: [is.line, coming?.savedAt == null && coming?.loading && 'The cargo prices are on their way.'] }), () => main(is.main)],
    cards: [
      () => card({ title: 'How it looks', size: 'l', parts: [ // as high for the smallest panel as for the largest, so nothing jumps
        pick({ about: 'How it looks', look: 'rows', value: s.look, rows: LOOKS.map(([value, words, line]) => ({ value, words, line })), onpick: (look) => save({ look }) }),
      ], side: shown(view, d) }),
      () => card({ title: 'Size and place', parts: [
        rows({ about: 'Size and place', key: 'more', rows: [
          choice('Letters', s.panelLetters, [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], (panelLetters) => ({ panelLetters })),
          choice('It shows', s.panelMore, [[false, 'The main thing'], [true, 'Everything']], (panelMore) => ({ panelMore })),
          choice('It stands', inCorner, [[false, 'Beside the thing'], [true, 'In a corner']], (on) => ({ panelCorner: !on ? '' : s.stripCorner === 'top-right' ? 'top-left' : 'top-right' })),
        ] }),
        inCorner && corners({ about: 'The corner of the panel', value: CORNERS[s.panelCorner], taken: s.stripAt ? {} : { [CORNERS[s.stripCorner]]: 'The step stands there' }, onpick: (at) => save({ panelCorner: at.replace(' ', '-') }) }),
      ] }),
      () => card({ title: 'When it comes', parts: [
        h('div', keyRow(view, d, 'scan', { words: 'Show the panel now', line: s.hover ? null : 'Works even while the panel is off.' }), keyRow(view, d, 'hover')),
        toggle({ words: 'Show the panel by itself', on: s.hover, onturn: (on) => save({ hover: on }) }),
        toggle({ words: 'Recognize job names too', on: s.hoverMissions, onturn: (on) => save({ hoverMissions: on }) }),
        toggle({ words: 'Read my ranks when I open Rep', line: s.hover ? null : 'Works while the panel comes by itself.', on: s.readRanks, onturn: (readRanks) => save({ readRanks }) }),
        toggle({ words: 'Read my storage when I open the Freight Manager', line: !s.hover ? 'Works while the panel comes by itself.' : !s.game ? 'Works while the helper is connected to the game.' : null, on: s.readStore, onturn: (readStore) => save({ readStore }) }),
        toggle({ words: 'Note prices I see at a cargo kiosk or in a shop', line: s.hover ? null : 'Works while the panel comes by itself.', on: s.notePrices, onturn: (notePrices) => save({ notePrices }) }),
        toggle({ words: 'Start a timer when I look at a refinery order', line: s.hover ? null : 'Works while the panel comes by itself.', on: s.readRefinery, onturn: (readRefinery) => save({ readRefinery }) }),
        toggle({ words: 'Also open it in this window', on: s.hoverFollow, onturn: (on) => save({ hoverFollow: on }) }),
      ] }),
      () => note({ sign: 'window', words: 'Run the game in borderless window mode, or Windows draws nothing over it.' }),
      () => fold({ words: 'How it works' }, () => texts(HOW, { kind: 'long' })),
      () => fold({ words: 'What it read last' }, () => (last ? [h('p', `Read ${howOld(last.at, 'ago')}. ${last.name ? `Recognized: ${last.name}` : 'No name recognized.'}`), last.lines.length > 0 && texts(last.lines.slice(0, 40), { kind: 'lines' })] : h('p.quiet', 'Nothing yet. This list stays on your computer and is gone when you close the helper.'))),
    ],
  };
}
