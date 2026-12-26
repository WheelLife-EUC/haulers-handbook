'use strict';
const WANT = { width: 1420, height: 940 };
const LEAST = { width: 860, height: 560 }; // with letters of 100 %
const SIZES = [1, 1.25, 1.5]; // of the letters
const SEEN = 240; // this much of the bar at the top must be on a screen, or the window counts as lost. At its right end stand the three buttons of Windows, 137 wide, and those move nothing
const TITLE = 30; // that much of its height is enough to get hold of it
const LARGE = 2560; // a screen this wide on which Windows makes nothing larger has very small letters
const BAR = { color: '#002d40', symbolColor: '#21b0ff' }; // --bar and --blue of ui/theme.css

const overlap = (a, b) => ({
  w: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x), h: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
});

/** Where the window opens: where it was last time, otherwise the middle of the second screen, so the game keeps the first. */
function pickBounds(saved, displays, primaryId) {
  if (saved && displays.some((d) => { const o = overlap({ ...saved, height: TITLE }, d.workArea); return o.w >= SEEN && o.h >= TITLE / 2; })) return { ...saved };
  const { workArea: a } = displays.find((d) => d.id !== primaryId) ?? displays[0];
  const width = Math.min(WANT.width, a.width);
  const height = Math.min(WANT.height, a.height);
  return { x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + (a.height - height) / 2), width, height };
}

/** Gives the window exactly this size. A scaled screen rounds sizes up, so without this it would grow a little at every start. */
function settle(win, want) {
  let ask = want;
  for (let tries = 0; tries < 3; tries++) {
    win.setBounds(ask);
    const got = win.getBounds();
    if (got.width === want.width && got.height === want.height) return;
    ask = { ...ask, width: ask.width + want.width - got.width, height: ask.height + want.height - got.height };
  }
}

/** The smallest window that everything finds room in, with letters of this size. */
const least = (size) => ({ width: Math.round(LEAST.width * size), height: Math.round(LEAST.height * size) });
const fits = (size, { workArea: a }) => { const { width, height } = least(size); return width <= a.width && height <= a.height; };
/** How large the letters are on this screen: as the player chose, else by the screen itself. Never larger than what it can hold. */
function lettersOn(chosen, display) {
  const wanted = chosen || (display.size.width >= LARGE && display.scaleFactor === 1 ? 1.25 : 1);
  return SIZES.findLast((s) => s <= wanted && fits(s, display)) ?? SIZES[0];
}
/** The sizes to choose from on this screen, and of those it cannot hold why: [{ size: 1.5, off: 'Needs a window 1290 wide' }]. */
const sizes = (display) => SIZES.map((size) => { const { width, height } = least(size); return { size, off: fits(size, display) ? null : width > display.workArea.width ? `Needs a window ${width} wide` : `Needs a window ${height} high` }; });
/** Larger letters need a larger window. It grows where it stands, and stays on its screen. */
function grown(bounds, size, { workArea: a }) {
  const { width: w, height: h } = least(size); const width = Math.max(bounds.width, w); const height = Math.max(bounds.height, h);
  if (width === bounds.width && height === bounds.height) return bounds;
  return { x: Math.max(a.x, Math.min(bounds.x, a.x + a.width - width)), y: Math.max(a.y, Math.min(bounds.y, a.y + a.height - height)), width, height };
}
/** The three buttons of the window, which Windows draws into our bar: as high as the bar is, see --top in ui/theme.css. */
const overlay = (size, height) => ({ ...BAR, height: Math.round((height / size < 700 ? 52 : 56) * size) });

module.exports = { pickBounds, settle, least, fits, lettersOn, sizes, grown, overlay, SIZES };
