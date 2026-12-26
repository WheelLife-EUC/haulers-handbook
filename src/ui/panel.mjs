import { LOOKS } from './looks/index.mjs';

const root = document.getElementById('card');
let link = document.getElementById('look');
let worn = null; // the look that the page wears, or will in a moment
let dressed = null; // whether its stylesheet comes
let newest = 0;

const pause = (ms) => new Promise((over) => setTimeout(over, ms));
/** Puts the stylesheet of a look in and says whether it came. Another program can hold the file shut for a moment, so it is asked for a few times. */
async function dress(name) {
  for (let left = 5; left; left--) {
    const next = link.cloneNode(); // each time a new link, because what one says about its sheet can still be about the one before
    next.href = `looks/${name}.css`;
    const came = new Promise((heard) => { next.addEventListener('load', () => heard(true)); next.addEventListener('error', () => heard(false)); });
    link.replaceWith(next);
    link = next;
    if (await came) return true;
    await pause(40);
    if (link !== next) return false; // another look is wanted by now
  }
  worn = null; // the next card asks for it again
  return false;
}
/** Comes back when the page wears this look and its letters are there, because a card is measured as soon as it is drawn. Says false if the look is not to be had. */
async function wear(name) {
  if (name !== worn) {
    worn = name;
    root.replaceChildren(); // the old card shall not be seen in the new look
    for (const what of ['class', 'style']) root.removeAttribute(what);
    dressed = dress(name);
  }
  if (!await dressed) return false;
  await Promise.all([...document.fonts].map((letters) => letters.load().catch(() => {}))); // without them there are others
  return true;
}

window.helper.on('card', async ({ turn, card, look, hint, letters = 1, full }) => {
  newest = turn;
  const name = Object.hasOwn(LOOKS, look) ? look : 'slim';
  const ready = await wear(name);
  if (turn !== newest) return;
  if (!ready) return window.helper.panelSize(turn, 0, 0); // no card is better than black letters on nothing
  root.style.zoom = letters;
  LOOKS[name].draw(root, card, { hint, full: full || undefined });
  const { right, bottom } = root.getBoundingClientRect();
  window.helper.panelSize(turn, right, bottom, !!root.querySelector('.hint')); // whether the key can be read on it
});
window.ran = true; // see load() in bridge.js
