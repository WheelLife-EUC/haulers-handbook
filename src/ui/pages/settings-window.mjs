// This window: can I read it well, and does it look the way I like? Three sizes of the letters to press, the player's own picture behind the pages, on top of other windows.
import { answer, block, buttons, card, h, kept, main, note, percent, pick, picture, rows, tiles, toggle } from '../parts/index.mjs';
import { ask, BEHIND, beside, same, sizeOf, SIZES, tell } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'This window';
export const live = same;

let own = null; // the picture behind the pages as an address: { file, name, url }. It is read once, not with every look at this page
const letGo = () => { if (own) URL.revokeObjectURL(own.url); own = null; };
/** What stands behind the pages: { name, url }, gone when its file is, null for none, undefined as long as this helper cannot do it at all. */
async function behind(view) {
  const file = view.settings.background; if (file && own?.file === file) return { name: own.name, url: own.url };
  let got; try { got = await view.call('background', {}); } catch { return undefined; }
  letGo(); own = got?.bytes ? { file, name: got.name, url: URL.createObjectURL(new Blob([got.bytes])) } : null;
  return own ? { name: own.name, url: own.url } : got ? { name: got.name } : file ? { gone: true } : null;
}
/** Why a size does not fit on this screen: [{ size, off }]. Without that call the page learns it from the first refusal. */
const room = (view) => view.call('sizes').catch(() => []);
export async function load(view) { const [d, back, fits] = await Promise.all([ask(view), behind(view), room(view)]); return { ...d, back, fits: fits ?? [] }; }

const NOT_ONE = 'This file is no picture the helper can show. Take a JPG or PNG.';
const cut = (name) => (name.length > 40 ? `${name.slice(0, 38).trimEnd()}…` : name);
export function draw(view, d) {
  const s = view.settings; const { back } = d; const now = sizeOf(view); const save = (patch) => view.call('setSettings', patch);
  const large = kept('too large', null); const why = (f) => (f === now ? null : d.fits.find((x) => x.size === f)?.off ?? (large.value && f >= large.value.size ? large.value.words : null)); // what is larger than a refused one fits no better
  const larger = SIZES.find((f) => f > now && !why(f)); const smaller = SIZES.findLast((f) => f < now); const next = larger ?? smaller; const wrong = kept('no picture', null);
  const size = async (to, undo = now) => {
    if (to === now) return;
    try { await view.letters(to * 100); tell(view, 'letters', `Letters ${percent(to)}`, undo ? { button: { words: `Back to ${percent(undo)}`, go: () => view.letters(undo * 100) } } : {}); } catch (err) { large.value = { size: to, words: err.message }; view.redraw(); }
  };
  const change = async (what) => { const got = await view.call('background', what); if (got || !what.pick) { letGo(); view.again(); } }; // the file may keep its name
  const choose = async () => { try { wrong.value = null; await change({ pick: true }); } catch (err) { wrong.value = /can't be read as a picture/.test(err.message) ? NOT_ONE : err.message; } view.redraw(); };
  const remove = async () => { await change({ remove: true }); tell(view, 'background', 'The picture was removed.', { undo: () => change({ undo: true }) }); };
  const there = back && !back.gone;
  return {
    ...beside(view, d, 'window'), fill: true,
    right: [
      () => answer({ at: 'scene', level: 1, words: larger ? 'Is this easy to read?' : now === SIZES.at(-1) ? 'This is the largest' : 'This is the largest that fits here', lines: ['Everything grows with it. The window gets larger if it has to.'] }),
      () => next && main({ sign: larger ? 'plus' : 'minus', words: larger ? 'Make it larger' : 'Make it smaller', go: () => size(next) }),
      () => block({ title: 'Letters', parts: [
        tiles(SIZES.map((f) => ({ id: f, over: percent(f), name: 'Agricium 10,000', zoom: f / now, line: why(f), off: why(f), pressed: f === now, go: () => size(f) })), { across: 3, about: 'Letters', key: 'letters' }),
      ] }),
    ],
    cards: [
      back !== undefined && (() => card({ title: 'Your own picture behind the pages', size: view.form === 'wide' ? null : 's', line: there ? cut(back.name) : [back && 'The picture is gone. Choose it again, or go on without one.', h('p.quiet', 'It stays on this PC. The helper keeps a small, dark copy.')].filter(Boolean), parts: [
        wrong.value && note({ sign: 'warn', tone: 'care', words: wrong.value }),
        buttons([{ words: there ? 'Change it' : 'Choose a picture', go: choose }, there ? { words: 'Remove it', go: remove } : back && { words: 'Go on without one', go: () => change({ remove: true }) }].filter(Boolean)),
      ], side: picture({ ...(there && back.url ? { url: back.url, dark: s.backgroundDark } : { name: BEHIND.window }), alt: 'Behind the pages now', plate: { words: 'So it looks now' } }) })),
      there && (() => card({ parts: [rows({ about: 'Your own picture', key: 'dark', rows: [{ id: 'dark', name: 'How dark', button: pick({ about: 'How dark', value: s.backgroundDark, rows: [{ value: 75, words: 'Dark' }, { value: 85, words: 'Darker' }, { value: 92, words: 'Almost black' }], onpick: (backgroundDark) => save({ backgroundDark }) }) }] })] })),
      () => toggle({ look: 'tile', words: 'Keep this window on top of other windows', on: s.onTop, onturn: (onTop) => save({ onTop }) }),
    ],
  };
}
