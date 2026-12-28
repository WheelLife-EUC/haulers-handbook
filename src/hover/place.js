'use strict';
const SPACE = 22; // between the mouse and the panel
const ASIDE = 0.1; // of the height: that far from the middle of the view, where somebody looks at a thing
const TOP = 0.12; // of the height

const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
const touches = (p, size, box) => box && p.x < box.x + box.w && p.x + size.width > box.x && p.y < box.y + box.h && p.y + size.height > box.y;

/**
 * Where to put the panel: beside the mouse, on the screen, off the mouse, and off the name that was read.
 * `area` is the screen; `name` is the box of the text that matched.
 */
function placePanel(cursor, size, area, name = null) {
  const right = cursor.x + SPACE;
  const left = cursor.x - SPACE - size.width;
  const down = cursor.y + SPACE;
  const up = cursor.y - SPACE - size.height;
  const nameOnRight = name && name.x + name.w / 2 > cursor.x;
  const fits = (x) => x >= area.x && x + size.width <= area.x + area.width;
  const sides = (nameOnRight ? [left, right] : [right, left]).sort((a, b) => fits(b) - fits(a));
  const spots = [];
  for (const x of sides) for (const y of [down, up]) spots.push({ x, y });
  if (name) { // where the room beside the mouse is too small for that: just below or above the name, or past its ends
    const [below, above] = [name.y + name.h + SPACE / 2, name.y - SPACE / 2 - size.height];
    for (const x of sides) for (const y of [below, above]) spots.push({ x, y });
    for (const x of [name.x + name.w + SPACE / 2, name.x - SPACE / 2 - size.width]) for (const y of [down, up]) spots.push({ x, y });
  }
  const fitted = spots.map((s) => ({
    x: clamp(s.x, area.x, Math.max(area.x, area.x + area.width - size.width)), y: clamp(s.y, area.y, Math.max(area.y, area.y + area.height - size.height)),
  }));
  const mouse = { x: cursor.x, y: cursor.y, w: 1, h: 1 };
  return fitted.find((s) => !touches(s, size, mouse) && !touches(s, size, name)) ?? fitted.find((s) => !touches(s, size, mouse)) ?? fitted[0];
}

/** The same for a thing in the world: it stands further off, at the height of the thing, on the side that leaves the thing and its name in view. */
function placeAside(middle, size, area, name = null) {
  const right = Math.max(middle.x + area.height * ASIDE, name ? name.x + name.w + SPACE : -Infinity);
  const left = Math.min(middle.x - area.height * ASIDE, name ? name.x - SPACE : Infinity) - size.width;
  const off = (x) => (x < area.x || x + size.width > area.x + area.width ? Infinity : Math.max(x - middle.x, middle.x - x - size.width));
  const x = off(left) < off(right) ? left : right;
  return { x: clamp(x, area.x, Math.max(area.x, area.x + area.width - size.width)), y: clamp(middle.y - size.height / 2, area.y, Math.max(area.y, area.y + area.height - size.height)) };
}

/**
 * Beside all that the game shows about a thing, at its height: the box in which the inventory describes it, the card of a shop, the row of a terminal.
 * In the inventory there is only the player towards the middle, and nothing to click.
 */
function placeByBox(box, size, area, mouse) {
  const [left, right] = [box.x - SPACE - size.width, box.x + box.w + SPACE];
  const onRight = box.x + box.w / 2 > area.x + area.width / 2;
  const y = clamp(box.y, area.y, Math.max(area.y, area.y + area.height - size.height));
  const spots = (onRight ? [left, right] : [right, left]).map((x) => ({ x, y }));
  return spots.find((s) => s.x >= area.x && s.x + size.width <= area.x + area.width && !touches(s, size, { ...mouse, w: 1, h: 1 })) ?? placePanel(mouse, size, area, box);
}

/** At the top of the middle: seen at once, and nothing is aimed at up there. */
const placeTop = (size, area) => ({ x: area.x + (area.width - size.width) / 2, y: area.y + area.height * TOP });

/** Where a card goes. `at` is the mouse, or the middle of the view while the game hides it (`aims`). A `note` is a line that needs no thing beside it. */
function placeCard({ at, size, area, name = null, aims = false, note = false }) {
  if (name?.own) return placeByBox(name, size, area, at);
  if (aims) return note ? placeTop(size, area) : placeAside(at, size, area, name);
  return placePanel(at, size, area, name);
}

/** May a panel stay where it is (`panel`) while the mouse goes on over the thing? Not on the mouse, not on the name, and not if that stands elsewhere now: the same thing can be in a list twice. */
function mayStay({ panel, at, name = null, before = null, aims = false }) {
  const on = (box) => touches(panel, panel, box);
  return !on({ ...at, w: 1, h: 1 }) && !on(name) && (aims || !name || !before || Math.abs(name.y - before.y) < Math.max(name.h, before.h) * 2);
}

module.exports = { placePanel, placeAside, placeCard, mayStay };
