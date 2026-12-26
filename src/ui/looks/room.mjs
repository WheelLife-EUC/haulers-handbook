// What each look does with a card that is too high.
const HEADINGS = 'h2, .word, .head';
/**
 * As long as the card is `over`, it loses what counts least: `least` says what goes first, and of each the last one goes first. What then holds nothing but its heading goes with it.
 * One large part can have made room for several small ones. So in the end everything that still fits comes back, what counts most first.
 */
export function makeRoom(root, least, over) {
  const stood = new Map(); // where a part was: in what, before what, and whether it only went because it was empty
  const drop = (el, empty = false) => {
    const up = el.parentNode;
    const all = [...up.childNodes];
    stood.set(el, { up, after: all.slice(all.indexOf(el) + 1), empty });
    el.remove();
    if (up !== root && [...up.children].every((x) => x.matches(HEADINGS))) drop(up, true);
  };
  /** Says whether it stands on the card again. What it was in can be gone for good. */
  const back = (el) => {
    const { up, after } = stood.get(el);
    const there = root.contains(up) || (stood.get(up)?.empty && back(up));
    if (there) up.insertBefore(el, after.find((x) => x.parentNode === up) ?? null);
    return there;
  };
  const gone = [];
  for (const part of least) for (const el of [...root.querySelectorAll(part)].reverse()) if (over()) { gone.unshift(el); drop(el); }
  for (const el of gone) if (back(el) && over()) drop(el);
}
