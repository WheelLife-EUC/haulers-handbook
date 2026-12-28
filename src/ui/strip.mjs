import { h, set } from './lib/dom.mjs';
import { findKeys, keyCaps, otherKeys } from './lib/coach.mjs';
import { speak, quiet } from './lib/speak.mjs';

const SIZES = [19, 17.5, 16, 15]; // of the letters, the largest first
const BYE = ['That was the last step.', 'You know your way around now.'];
const DEPENDS = 'Pick your place in the window for more.';
const ALWAYS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`)].map((keys) => ({ keys })); // some actions name a key that their step does not list
const root = document.getElementById('strip');
const page = document.documentElement.style;
let newest = 0;
let words = BYE; // what is read aloud
let heard = null; // what was read to its end last

const ours = (combo, does) => h('span.ours', combo.replace('Control', 'Ctrl').split('+').map((key) => h('kbd', key)), does);
const bound = (text) => text.replace(/(?<=\d) (?=\p{L})/gu, '\u00a0'); // a number and what it counts stay on one line
/** The keys to press stand out, because they are what somebody looks for who is flying. */
const marked = (text, keys) => findKeys(text, [...keys, ...ALWAYS]).map((p) => (p.keys ? keyCaps(p.keys) : bound(p.text)));
/** A row below the actions. Its word stands under their numbers. */
const row = (word, kind, ...kids) => h('section', { class: kind }, h('b', word), h('div', kids));

/** What the helper's own keys do with it. A step the game sees done needs none, and an answer of Help is not ticked off: it goes, and the step under it is back. Of an idea there is another one. */
const foot = ({ lent, idea, back, ticks }, doneKey, hideKey, moveKey, backKey, swapKey) => h('footer', h('div',
  lent ? (back && doneKey ? ours(doneKey, 'Back to my step') : !hideKey && h('span', 'Put it away in the window')) : idea ? doneKey && ours(doneKey, 'Another idea') : ticks ? h('span', ticks) : doneKey ? ours(doneKey, 'Done') : h('span', 'Tick it off in the window'),
  swapKey && ours(swapKey, 'Change loop'), backKey && ours(backKey, 'Step back'), hideKey && ours(hideKey, 'Hide'), !swapKey && moveKey && ours(moveKey, 'Move'))); // four keys are the most that fit

/** While the player moves it: all of it can be grabbed, and this says so. */
const grip = (moveKey) => h('section.grip', h('b', 'MOVE'), h('div', h('p', 'Drag me where you want me.'), h('p', 'No mouse? Press ', h('kbd', 'F1'), ' in the game first.'),
  h('p', h('button', { onclick: () => window.helper.call('moveStrip') }, 'Done'), moveKey && [' or ', ours(moveKey, '')])));
const moving = (now) => now.moves && grip(now.moveKey);

/** Where they are on their way: the waypoint that is behind them, the one to go to and the next ones. The line runs through the narrow column. */
const trail = (all, { n, of }) => h('section.trail', { ariaLabel: `Waypoint ${n} of ${of}` }, h('ol', all.map(({ at, state }) => h('li', { class: state }, h('i'), h('span', at)))));

function card({ step, doneKey, hideKey, moveKey, backKey, swapKey, at, moves }, shown, extra) {
  if (!step) return h('div.card.bye', h('header', h('p'), h('div', h('h1', BYE[0]), h('p', BYE[1]))));
  const { n, of, how, keys, way, elsewhere, lent, idea, job, why, then, about, point } = step;
  const rest = how.length - shown;
  const others = extra ? otherKeys(how, keys) : [];
  return h('div.card', moving({ moves, moveKey }),
    h('header', h('p', h('b', lent ? 'HELP' : idea ? 'IDEA' : n === null ? 'NOW' : 'STEP'), n !== null && [h('i', n), ` of ${of}`]), about ? h('div', h('h1', step.title), h('p.about', about)) : h('h1', step.title)),
    n !== null && h('progress', { max: of, value: n - 1 + (point ? (point.n - 1) / point.of : 0) }),
    how.length > 0 && h('section.do',
      h(how.length > 1 ? 'ol' : 'ul', how.slice(0, shown).map((text) => h('li', h('span', marked(text, keys))))),
      rest > 0 && h('p.rest', `and ${rest} more in the window`)),
    step.trail && trail(step.trail, point),
    why && row('WHY', 'way', bound(why)),
    job && row('JOB', 'way', bound(job)),
    way ? row('PLACE', 'way', bound(way)) : elsewhere && row('PLACE', 'rest', DEPENDS),
    then && !step.trail && row('NEXT', 'way', bound(then)),
    others.length > 0 && row('KEYS', 'keys', h('ul', others.map((k) => h('li', keyCaps(k.keys), k.action)))),
    !moves && foot(step, doneKey, hideKey, !at && moveKey, backKey, swapKey));
}

/** As large as it fits into the usual height. What is long even in small letters may get taller, then wider, and only then something is left out: first the keys that no action names, then the last actions. */
function fit(now) {
  const { scale, width, wide, height, most } = now.room;
  const all = now.step?.how.length ?? 0;
  const small = SIZES.at(-1);
  const fits = (size, limit, shown = all, extra = true) => { page.fontSize = `${size * scale}px`; set(root, card(now, shown, extra)); return root.getBoundingClientRect().height <= limit; };
  page.setProperty('--px', `${scale}px`);
  root.style.width = `${width}px`;
  if (SIZES.some((size) => fits(size, height)) || fits(small, most)) return;
  root.style.width = `${wide}px`;
  if (fits(small, most)) return;
  for (let shown = all; !fits(small, most, shown, false) && shown > 1;) shown--;
}

window.helper.on('strip', async (now) => {
  const { step, corner, turn, fresh, moves } = now;
  newest = turn;
  await Promise.all([...document.fonts].map((letters) => letters.load().catch(() => {}))); // it is measured as soon as it is drawn, and other letters are wider
  if (turn !== newest) return;
  words = step ? [step.title, step.why, ...step.how, step.way ?? (step.elsewhere && DEPENDS), step.then && `After that: ${step.then}`].filter(Boolean) : BYE;
  root.className = `${corner}${fresh ? '-fresh' : ''}${moves ? '-moves' : ''}`.replaceAll('-', ' ');
  fit(now);
  window.helper.panelSize(turn, root.offsetWidth, root.getBoundingClientRect().height + 1); // with the pixel below it, see strip.css
});
/** `again` means that the player was away: then only what was cut off is read once more. */
window.helper.on('read', async ({ volume, again }) => {
  const text = words.join(' ');
  if (again && text === heard) return;
  heard = null;
  if (await speak(words, { volume })) heard = text;
});
window.helper.on('quiet', quiet);
window.ran = true; // see load() in bridge.js
