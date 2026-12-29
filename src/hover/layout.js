'use strict';
// Rules about where text sits: rows, titles, prices under names. All sizes are in text heights, so any screen works.
const { fold, isAmount, isButton } = require('./reading');

/** Height of one line of text; a joined line holds two. */
const tall = (l) => (l.joined ? l.h / 2 : l.h);
const inside = (l, box) => l.x >= box.x && l.y >= box.y && l.x + l.w <= box.x + box.w && l.y + l.h <= box.y + box.h;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const middle = (l) => l.y + l.h / 2;
const sameRow = (a, b) => Math.abs(middle(a) - middle(b)) < Math.max(a.h, b.h) * 0.6;
/** Is the mouse at the height of this line? */
const inBand = (l, p) => p.y >= l.y - l.h / 2 && p.y <= l.y + l.h * 1.5;
/** Same left edge, or centred under each other. */
const aligned = (a, b, room) => Math.abs(a.x - b.x) < room || Math.abs(a.x + a.w / 2 - (b.x + b.w / 2)) < room;

/** How far the mouse is from a line. Up and down count for more, since rows of text sit close together. */
function gap(l, p) {
  const dx = Math.max(l.x - p.x, 0, p.x - (l.x + l.w));
  const dy = Math.max(l.y - p.y, 0, p.y - (l.y + l.h));
  return Math.hypot(dx, dy * 1.5);
}

/** Size of the print. A line's box is taller when its letters reach up ("K", "l") or down ("g", "p"), so take that out. */
function printSize(l) {
  const up = /[A-Zbdfhklt0-9"'|([]/.test(l.text) ? 0.72 : 0.52;
  const down = /[gjpqy,;()[\]|/]/.test(l.text) ? 0.2 : 0;
  return l.h / (up + down);
}

/** Has this line an amount beside it that stands in a column of amounts? Then it is a row of a table. */
function isTableRow(l, texts) {
  const inColumn = (a, b) => a !== b && isAmount(b) && !sameRow(a, b) && Math.abs(middle(a) - middle(b)) < a.h * 12 && (Math.abs(a.x - b.x) < a.h || Math.abs(a.x + a.w - (b.x + b.w)) < a.h);
  return texts.some((a) => a !== l && isAmount(a) && sameRow(a, l) && texts.some((b) => inColumn(a, b)));
}

/** The bigger text a line sits under, like the title of an item's own box. In small print a pixel or two more is no other size. */
function titleOf(l, texts) {
  let best = null;
  const size = printSize(l);
  for (const a of texts) {
    const space = l.y - (a.y + a.h);
    if (a === l || printSize(a) < Math.max(size * 1.3, size + 4) || space < -a.h * 0.3 || space > a.h * 10) continue;
    if (l.x + l.w < a.x - a.h * 2 || l.x > a.x + a.w + a.h * 2) continue;
    if (!best || a.y + a.h > best.y + best.h) best = a;
  }
  return best && !isTableRow(best, texts) ? best : null;
}

/**
 * The name an amount stands under, as on a shop card. Two amounts may stand on each other, such as a price and a stock;
 * three or more are a column of a table, and what is above that is a heading.
 */
function headOf(l, texts) {
  const next = (from, down) => texts.filter((a) => a !== from && aligned(a, from, Math.max(a.h, from.h) * 2)
    && (down ? a.y > from.y && a.y - (from.y + from.h) < from.h * 4 : a.y < from.y && from.y - (a.y + a.h) < Math.max(a.h, from.h) * 2.5)).sort((a, b) => (down ? a.y - b.y : b.y - a.y))[0];
  let amounts = 1;
  let up = next(l, false);
  while (up && isAmount(up) && amounts < 3) { amounts++; up = next(up, false); }
  for (let low = next(l, true); low && isAmount(low) && amounts < 3; low = next(low, true)) amounts++;
  return amounts < 3 && up && !isAmount(up) ? up : null;
}

/** Are there words between a name and an amount in its row? Then the amount is theirs. */
const isParted = (a, l, texts) => texts.some((o) => o !== a && o !== l && !isAmount(o) && !isButton(o) && sameRow(o, l) && o.x > Math.min(a.x + a.w, l.x + l.w) && o.x < Math.max(a.x, l.x));

/**
 * The text that a line belongs to: an amount to the name right above it or in its row, small text to its title.
 * `isName` says which lines hold a known name.
 */
function ownerOf(l, texts, isName) {
  if (isAmount(l)) {
    const head = headOf(l, texts);
    if (head) return head;
    const row = texts.filter((a) => isName(a) && sameRow(a, l) && !isParted(a, l, texts));
    const left = row.filter((a) => a.x < l.x).sort((a, b) => b.x - a.x)[0];
    if (left) return left;
    const right = row.filter((a) => a.x - (l.x + l.w) < l.h * 12).sort((a, b) => a.x - b.x)[0];
    if (right) return right;
  }
  const title = titleOf(l, texts);
  if (title) return title;
  // A value on the right side of a box: ask the label beside it.
  const label = texts.filter((a) => a !== l && sameRow(a, l) && a.x + a.w <= l.x && l.x - (a.x + a.w) < l.h * 14).sort((a, b) => b.x - a.x)[0];
  return label ? titleOf(label, texts) : null;
}

/** The game describes an item in lines such as "Item Type: Laser Cannon". */
const isFact = (l) => /^[a-z][a-z .]{2,24}:\s*\S|^capa\S{2,5} \d/i.test(l.text); // "Capacity. 2500 µSCU"
/** What it is about, "item type". Null for other text. */
const kindOf = (l) => { const kind = l.text.match(/^([a-z][a-z ]{2,14}?) ?[:;.,]/i)?.[1]; return kind ? fold(kind.toLowerCase()) : null; };
/** "Volume: 610 µSCU", which stands right under a name. Often read as "Vol me", "Vo\urne", "voturne•" or "Volumæ". */
const isVolume = (l) => /^v[o0].? ?u?,? ?(?:m|rn|[int]n|ni|n) ?[eæ€pv][a-z_]?(?![a-z])/i.test(l.text);
/** Often only the end of that is read, as "480 pscu" or "pscu". */
const isVolumeEnd = (l) => !isVolume(l) && /(?:^|\s)[pµu][s5]c(?:u|[il1|]j)$/i.test(l.text);
const COUNT = '[\\dOoIl|SBZ]{1,3}';
/** "Available: 4", on a card in the loadout of a ship. Small print at a slant, so often read as "Awil•bh: O". */
const AVAILABLE = new RegExp(`^A[vw]\\S{0,6}[bm][il1|hb]\\S{0,2}:(?: ?${COUNT})?$|^Ava[il1|]{1,3}ab[il1|]e(?: ${COUNT})?$`);
/** That, and "In Use: 1" below it, often read as "In Ike:" or "h the:". */
const isStock = (l) => AVAILABLE.test(l.text) || /^(?:in use\b|(?:[il1|]n|h) \S{2,4}:)/i.test(l.text);
/** One of those that only an item's own box has. */
const isBoxFact = (l) => isFact(l) && !isVolume(l) && !isStock(l);
/** A line of a longer text. */
const isTelling = (l) => !isFact(l) && (l.text.match(/[a-z]{2,}/gi) ?? []).length > 3;
const below = (l) => l.y + l.h;
/** How wide its letters are on the whole. That says how large the print is even if one of them was misread. */
const wide = (l) => l.w / l.text.length;
/** Starts at the same place from the left. */
const flush = (a, b) => Math.abs(a.x - b.x) < Math.max(a.h, b.h) * 1.1;

/** The lines of a name that ends right above `l`, from the top. `whole` is false if there is room for one more that was missed, `headless` true if there was one above them that is none of these: read together with the picture beside it, or outside of what was read. `far` is in heights of the smaller print, so a heading in large letters is no name. */
function nameAbove(l, texts, far) {
  const lines = [];
  let whole = true;
  for (let next = l; lines.length < 3; next = lines[0]) {
    const space = (a) => next.y - below(a);
    const [up] = texts.filter((a) => a !== next && flush(a, l) && !isFact(a) && !isVolume(a) && space(a) > -a.h * 0.5 && space(a) < (lines.length ? a.h * 0.9 : Math.min(a.h, l.h) * far)).sort((a, b) => below(b) - below(a));
    if (!up) break;
    if (space(up) > up.h * 1.2) whole = false;
    lines.unshift(up);
  }
  const [top] = lines;
  const headless = !!top && (!!top.edge || texts.some((a) => a !== l && !lines.includes(a) && a.y < top.y && top.y - below(a) < top.h * 0.9 && a.x < top.x + top.w && top.x < a.x + a.w));
  return { lines, whole, headless };
}

// A card of a shop's list, in heights of its letters, from where the name starts: the picture stands left of that, the button under the picture. The next column starts at 20.
const CARD = { left: 12.4, right: 19.4, up: 1, down: 12.4 };
/** The cards of a shop's list: a name, "Volume: 610 µSCU" right under it, and a price. An item's own box goes on with more facts. */
function shopCards(texts) {
  const cards = [];
  const isRest = (l) => isVolumeEnd(l) && !texts.some((v) => isVolume(v) && sameRow(v, l) && v.x < l.x && l.x - v.x < l.h * 8);
  for (const l of texts.filter((t) => isVolume(t) || isRest(t))) {
    // Of such a rest only the name above it says where its line began.
    const [over = l] = isVolume(l) ? [] : texts.filter((a) => a.x <= l.x && l.x - a.x < l.h * 8 && a.y < l.y && l.y - below(a) < l.h * 2.4 && !isAmount(a) && !isButton(a)).sort((a, b) => below(b) - below(a));
    const v = { ...l, x: over.x };
    if (texts.filter((a) => isBoxFact(a) && flush(a, v) && a.y > v.y && a.y - v.y < v.h * 12).length > 1) continue;
    const name = nameAbove(v, texts, 3);
    if (name.lines.length) cards.push(name);
  }
  const heights = cards.map((c) => c.lines[0].h).sort((a, b) => a - b);
  const h = heights[heights.length >> 1];
  const boxes = cards.map((c) => {
    const [first] = c.lines;
    const under = Math.min(...texts.filter((l) => flush(l, first) && l.y > first.y + 9 * h).map((l) => l.y)); // the name on the next card, also if that was not made out
    return { ...c, x: first.x - CARD.left * h, y: first.y - CARD.up * h, w: (CARD.left + CARD.right) * h, h: Math.min((CARD.up + CARD.down) * h, under - first.y) };
  });
  return boxes.flatMap((c) => {
    const next = Math.min(...boxes.filter((o) => o.x > c.x + c.w && o.x < c.x + c.w * 1.15).map((o) => o.x)); // the next column
    return next < Infinity ? [{ ...c, w: next - c.x }] : [c, { ...c, lines: [], x: c.x + c.w, w: 2 * h }]; // right beside the last one nothing belongs to another name
  });
}

// Cards that have a certain line on each of them. How far they go from the start of that line, and where the name is: its start and its middle. All in widths of a letter.
// `higher`: on some cards the name stands up to so much further up. `letters` says how many the line really has, for in small print some of them are often read as one or as two.
const upTo = (...ends) => (text) => ends[Math.min(text.split(' ').length, ends.length) - 1];
const MARKED = [
  { mark: /^AVA[^\s:]{3,6} [a-z]{1,3}[gcs][o0]\b/i, letters: upTo(9, 15, 20, 26), left: 31.2, up: 10.2, right: 27.7, down: 9.8, name: [-20.6, -6.8], higher: 4 }, // the terminal for cargo, "AVAILABLE CARGO SIZE (SCU)"
  { mark: /^ca[a-z]{1,2}[o0] s[il1|r][a-z]e\b/i, letters: upTo(5, 10, 16), left: 41.2, up: 10.2, right: 17.7, down: 9.8, name: [-30.6, -6.8], higher: 4 }, // the same without its first word
  { mark: AVAILABLE, letters: (text) => (new RegExp(`${COUNT}$`).test(text) ? 12 : 8.7), left: 18.6, up: 11.7, right: 29.8, down: 6.4, name: [0, -9.2] }, // the loadout of a ship, "Available: 4". Without the number its letters are narrow ones
  { mark: /^\d{1,4} avg\W{1,2}[qo0]$/i, letters: (text) => text.length, left: 40.4, up: 5.4, right: 32.7, down: 14.2, name: [-27.8, 0.8] }, // a material where things are made, "1000 Avg. Q"
  // The places for parts in a ship, listed beside the cards of its loadout: "Cooler 1", and right below it the part in it.
  ...[[/^(?:c\S{2,3}er [\dil|]|c[o0]{2}[il1|]er)$/i, 6], [/^p\S{1,4} p[il1|]ant(?: [\dil|])?$/i, 11], [/^[qo0]\S{0,5}n\S{0,6} [do]\S?r\S{2,3}$/i, 13], [/^\S{2,7}[dt] \S{1,3}ne\S{3,6}(?: [\dil|])?$/i, 16]]
    .map(([mark, n]) => ({ mark, slot: true, letters: (text) => n + (/ [\dil|]$/i.test(text) ? 2 : 0), left: 0.6, up: 2, right: 30.5, down: 6, name: [0, 2.9] })),
  { mark: /^(?:weapon|turret|missile rack|bomb rack|radar|life support|flight blade|jump module|quantum enforcement|tractor beam|mining laser|salvage head|emp|paint)(?: [\dil|])?$/i, slot: true, letters: (text) => text.length, left: 0.6, up: 2, right: 30.5, down: 6, name: [0, 2.9] },
];
const isSlot = (l) => MARKED.some((kind) => kind.slot && kind.mark.test(l.text));
/** What a terminal for cargo says under a name. */
const LEVEL = /inventory|\bs ?[ti1r][o0]c[kxh]\W*$|demand|^ou[tri] o[ft]\b/i;
const isLevel = (l) => isAmount(l) || LEVEL.test(l.text);
/** What the game prints right above or under the name of a thing. */
const isBesideName = (l) => isStock(l) || isVolume(l) || LEVEL.test(l.text) || isSlot(l);
/** Is there more of a name under its last line? That may have been read together with the picture beside it ("LAX SALVAGE"), or not at all: then what the terminal says under a name stands a line lower. */
const goesOn = (last, texts) => texts.some((l) => { const space = middle(l) - below(last); return !isLevel(l) && !isFact(l) && !isStock(l) && space > 0 && space < last.h * 1.2 && l.x < last.x - last.h && l.x + l.w > last.x + last.h * 2; })
  || texts.some((l) => LEVEL.test(l.text) && flush(l, last) && l.y - below(last) > last.h * 1.2 && l.y - below(last) < last.h * 3);
/** Such cards. One whose name was not read has no `lines`, but still nothing on it belongs to another name. */
function markedCards(texts) {
  const isTitle = (kind, l) => kind.mark.test(l.text) && !(kind.slot && texts.some((a) => flush(a, l) && a.y < l.y && l.y - below(a) < l.h * 0.9)); // the second line of a name may be "Flight Blade" too
  const cards = MARKED.flatMap((kind) => texts.filter((l) => isTitle(kind, l)).map((mark) => {
    const u = mark.w / kind.letters(mark.text);
    const card = { x: mark.x - kind.left * u, y: mark.y - kind.up * u, w: (kind.left + kind.right) * u, h: (kind.up + kind.down) * u };
    const [first] = texts.filter((l) => l !== mark && !isSlot(l) && Math.abs(l.x - mark.x - kind.name[0] * u) < u * 3 && middle(l) - mark.y - kind.name[1] * u < u * 2 && mark.y + kind.name[1] * u - middle(l) < u * (kind.higher ?? 2) && !isLevel(l)).sort((a, b) => a.y - b.y);
    const lines = first ? [first] : [];
    for (let next = first; next && lines.length < 3;) {
      const up = lines.at(-1);
      next = texts.find((l) => l !== mark && l.y > up.y && l.y - below(up) < l.h * 0.9 && flush(l, up) && !isLevel(l) && !isFact(l));
      if (next) lines.push(next);
    }
    return { ...card, mark, slot: kind.slot, lines, whole: !lines.some((a) => texts.some((l) => !lines.includes(l) && isCutOff(a, l, texts))) && !(lines.length && goesOn(lines.at(-1), texts)) };
  }));
  return cards.filter((c) => !c.slot || cards.some((o) => o.slot && o.lines.length && Math.abs(o.x - c.x) < c.mark.h * 2)); // the words alone may be a list of kinds of things
}

const cardsIn = (texts) => [...shopCards(texts), ...markedCards(texts)];
/** The card that the mouse is on. They are drawn a little large here, so one ends where the next one begins, and between two columns it is the one the mouse is deeper in. */
function cardAt(cards, cursor) {
  const on = cards.filter((c) => gap(c, cursor) === 0).filter((c, _, all) => !c.slot || all.every((o) => o.slot)); // a slot ends where a card beside it begins
  const deep = (c) => Math.min(cursor.x - c.x, c.x + c.w - cursor.x);
  const column = on.reduce((a, b) => (deep(b) > deep(a) ? b : a), on[0]);
  return on.filter((c) => Math.abs(c.x - column.x) < c.w / 4).sort((a, b) => b.y - a.y)[0] ?? null;
}

/**
 * The box that the inventory opens for an item, beside the character and far from the mouse: a name as small as the rest, and facts under it.
 * Of two the upper one counts, since the lower one is about what the player wears. Null if there is none.
 */
function ownBox(texts) {
  const facts = texts.filter((l) => isFact(l) || isVolume(l)).sort((a, b) => a.y - b.y);
  // About a gem or a plushie there is only its volume and a text.
  const isTold = (f) => isVolume(f) && texts.some((l) => isTelling(l) && flush(l, f) && l.y > f.y && l.y - below(f) < f.h * 7);
  const first = facts.find((f) => isTold(f) || facts.filter((l) => isBoxFact(l) && flush(l, f) && l.y > f.y && l.y - f.y < f.h * 14).length > 1);
  if (!first) return null;
  const name = nameAbove(first, texts, 5);
  if (!name.lines.length || wide(name.lines[0]) > wide(first) * 1.6) return null; // in a shop the name of the chosen thing is larger
  if (texts.some((l) => isTelling(l) && flush(l, first) && l.y < name.lines[0].y)) return null; // the end of the upper box, whose name was not read
  const column = texts.filter((l) => flush(l, first) && l.y >= name.lines[0].y).sort((a, b) => a.y - b.y);
  if (!column.some((l) => isAboutItem(l) || /^(?:size|grade|class)\b/i.test(l.text))) return null; // the text of a contract, or a list of jobs
  const all = column.slice(0, 1);
  for (const l of column.slice(1)) { if (l.y - below(all.at(-1)) > first.h * 5) break; all.push(l); }
  const x = Math.min(...all.map((l) => l.x));
  const right = Math.max(...all.map((l) => l.x + l.w));
  const rest = texts.filter((l) => l.x < right && !name.lines.includes(l) && name.lines.some((a) => l.x > a.x && isCutOff(a, l, texts))); // a word between was missed
  const goesOn = texts.some((l) => /[a-z]{2}/i.test(l.text) && !name.lines.includes(l) && l.x < right && name.lines.some((a) => l.x > a.x && sameRow(a, l))); // so may a longer one
  // Each fact stands in a box once. Where one comes again it is the box below, about what the player carries, and that one begins with its name.
  const again = all.find((l, i) => kindOf(l) && all.slice(0, i).some((a) => kindOf(a) === kindOf(l)));
  const end = again ? nameAbove(again, all, 5).lines[0]?.y ?? again.y : Infinity;
  return { ...name, whole: name.whole && !goesOn, rest, below: all.filter((l) => !name.lines.includes(l) && l.y < end), x, y: all[0].y, w: right - x, h: below(all.at(-1)) - all[0].y };
}

const isAboutItem = (l) => isVolume(l) || /^(?:item type|manufacturer|capacity)\b/i.test(l.text);
/**
 * The lines of such boxes that stand well beside the mouse. There may be more than one, and under them what the player carries,
 * so only a look at the whole place tells which of all that the mouse is on (`ownBox`). With `items` not those about anything else, such as a contract.
 */
function farBoxes(texts, cursor, items = false) {
  const far = new Set();
  for (const f of texts.filter(isBoxFact)) {
    if (far.has(f)) continue;
    const column = texts.filter((l) => flush(l, f));
    if (column.filter(isBoxFact).length < 2 || (items && !column.some(isAboutItem))) continue;
    const first = column.filter((l) => isFact(l) || isVolume(l)).reduce((a, b) => (a.y < b.y ? a : b));
    const { lines } = nameAbove(first, texts, 5);
    if (lines.length && wide(lines[0]) > wide(first) * 1.3) continue; // a heading
    const beside = Math.max(f.x - cursor.x, cursor.x - Math.max(...column.map((l) => l.x + l.w)));
    if (beside > f.h * 4) for (const l of column) far.add(l); // one that opens at the mouse is closer
  }
  return far;
}

/** Items' own boxes: a title with three or more lines close under it that are facts or smaller print. A shop card has fewer. */
function boxesIn(texts) {
  const down = [...texts].sort((a, b) => a.y - b.y);
  const boxes = [];
  for (const title of down) {
    if (isAmount(title) || isFact(title)) continue;
    const size = printSize(title);
    const list = [];
    let bottom = title.y + title.h;
    for (const l of down) {
      if (l.y <= title.y + title.h / 2 || l.x + l.w < title.x - title.h * 2 || l.x > title.x + title.w + title.h * 2) continue;
      if (l.y - bottom > l.h * 2.5 || printSize(l) > size * 1.35) break; // a large space or larger print ends the box
      list.push(l);
      bottom = Math.max(bottom, l.y + l.h);
    }
    if (list.length < 3 || isTableRow(title, texts)) continue;
    if (list.filter(isFact).length < 2) {
      const sizes = list.map(printSize).sort((a, b) => a - b);
      if (size < sizes[sizes.length >> 1] * 1.2 || list.filter((l) => isTableRow(l, texts)).length > list.length / 2) continue;
    }
    const all = [title, ...list];
    const x = Math.min(...all.map((l) => l.x));
    boxes.push({ title, x, y: title.y, w: Math.max(...all.map((l) => l.x + l.w)) - x, h: bottom - title.y });
  }
  return boxes;
}

/** More words soon after a name mean the reader missed one in between, so the name is not complete. */
function isCutOff(name, l, texts) {
  const hole = Math.max(l.x - (name.x + name.w), name.x - (l.x + l.w));
  if (name.joined || !sameRow(name, l) || hole <= 0 || hole > name.h * 6 || Math.abs(l.h - name.h) > name.h * 0.5 || isAmount(l) || !/[a-z]{3}/i.test(l.text)) return false;
  // Text of its own right below it makes it the next shop card, not the rest of this name.
  return !texts.some((t) => t !== l && t.y > l.y && t.y - (l.y + l.h) < l.h * 1.5 && aligned(t, l, l.h));
}

module.exports = { tall, inside, overlap, inBand, aligned, sameRow, gap, headOf, isParted, ownerOf, boxesIn, cardsIn, cardAt, ownBox, farBoxes, isCutOff, isBesideName };
