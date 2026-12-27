'use strict';
// The page of a shop for gear: a card for each thing, with its name, "Volume: 610 µSCU", the price and the button QUICK BUY. That button is all that tells which side a price is on, so without it nothing is read.
// Only the side on which the player buys was ever seen in a picture. A page on which a shop buys, and the pages of the ship dealers, are not known, and nothing is read there.
const { cardsIn } = require('./layout');
const { digits, around } = require('./kiosk');

const BUTTON = /^quick buy$/i;
const OTHER = /^quick (?!buy$)\S+$/i; // "QUICK SELL", say: then nobody knows what the prices mean
// Where things are on a card, measured from the start of its name, and how wide the print of the price is. All in widths of the button, which is always the same two words.
const PRESS = { x: [-1.75, -1.3], y: [1.45, 1.85] };
const PRICE = { x: [-0.02, 0.2], y: [0.85, 1.2] }; // with the sign of the money. One that starts further in lost it, and maybe a digit too
const WIDTH = { sign: 0.22, digit: 0.22, 1: 0.08, comma: 0.08, off: 0.07 };

const within = (n, [from, to]) => n >= from && n <= to;
/** "¤ 1,472" → { price, unsure } | null. The sign of the money is read as any letter. The line has to be as wide as so many digits are: else one was lost, or the sign was taken for one. */
function priceOf(l, u) {
  const [, sign, said] = /^([^\d.,\s])\s?([\dOoQDSsIl|i.,]+)$/.exec(l.text.trim()) ?? [];
  if (!sign || /[SsIl|iBGZzbgqOoQD]/.test(sign)) return null;
  const got = digits(said);
  if (!got?.n) return null;
  const wide = [...said].reduce((sum, c) => sum + (/[.,]/.test(c) ? WIDTH.comma : /[1Il|i]/.test(c) ? WIDTH[1] : WIDTH.digit), WIDTH.sign);
  return Math.abs(l.w / u - wide) > WIDTH.off ? null : { price: got.n, unsure: got.unsure };
}

/** Can these lines around the mouse be from such a page? */
const isShop = (lines) => lines.some((l) => BUTTON.test(l.text.trim())) && !lines.some((l) => OTHER.test(l.text.trim()));

/**
 * Every card of such a page that was read whole. `identify(lines, { x, y })` finds the thing there, `{ id }` or null.
 * → { open, cards: [{ id, name, price, unsure, side: 'buy', box }], area }, in the way of readKiosk(). A shop for gear doesn't say how many it has.
 */
function readShop(lines, { identify }) {
  const none = { open: false, cards: [], area: null };
  if (!isShop(lines)) return none;
  const buttons = lines.filter((l) => BUTTON.test(l.text.trim()));
  const widths = buttons.map((l) => l.w).sort((a, b) => a - b);
  const u = widths[widths.length >> 1];
  const cards = cardsIn(lines).filter((c) => !c.mark && c.lines.length).flatMap((c) => {
    const [name] = c.lines;
    const at = (l, spot) => within((l.x - name.x) / u, spot.x) && within((l.y - name.y) / u, spot.y);
    const press = buttons.filter((l) => at(l, PRESS));
    const row = lines.filter((l) => !c.lines.includes(l) && /\d/.test(l.text) && within((l.x - name.x) / u, [-0.1, 1.5]) && within((l.y - name.y) / u, PRICE.y));
    if (press.length !== 1 || row.length !== 1 || !at(row[0], PRICE)) return [];
    const got = priceOf(row[0], u);
    const hit = got && identify(lines, { x: name.x + name.w / 2, y: name.y + name.h / 2 });
    if (!hit?.id) return [];
    const [x, y] = [press[0].x, name.y];
    return [{ id: hit.id, name: c.lines.map((l) => l.text).join(' '), ...got, side: 'buy', box: { x: Math.round(x), y: Math.round(y), w: Math.round(Math.max(...c.lines.map((l) => l.x + l.w)) - x), h: Math.round(press[0].y + press[0].h - y) } }];
  });
  const sure = cards.filter((c) => cards.filter((o) => o.id === c.id).length === 1);
  return { open: true, cards: sure, area: sure.length ? around(sure.map((c) => c.box)) : null };
}

module.exports = { readShop, isShop };
