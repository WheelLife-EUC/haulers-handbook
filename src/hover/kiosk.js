'use strict';
// The terminal for cargo: what each card on it says, and the looking at it again and again while it is open.
const { cardsIn, sameRow } = require('./layout');

// The mark in the middle of a card, "AVAILABLE CARGO SIZE (SCU)", or the same without its first word. The loadout of a ship and the pages for making things have cards with other marks.
const MARK = /^AVA[^\s:]{3,6} [a-z]{1,3}[gcs][o0]\b|^ca[a-z]{1,2}[o0] s[il1|r][a-z]e\b/i;
// The list of the shop is under the first of these headings. Beside it may be a list of the player's own cargo, with cards that look the same.
const SHOP = /^[s5]h[o0]p [il1|]nvent[o0]r[yv]$/i;
const PAGE = /^l[o0]ca[il1|] market va[il1|]ue$/i; // it is there before any card is, while the player still picks a place
const LABEL = /[qo0g]uant|ant[il1|]t[yv]$/i; // "SHOP QUANTITY": where that stands beside the name, the amount is under it
const WIDE = 58.9; // widths of a letter of that mark from one side of a card to the other, as in layout.js
const LETTER = 1.16; // a letter of the price, in the same
const FAR = 3; // times the reported price, or that part of it. So much is more often a lost or an added digit than news
const SIZES = [1, 2, 4, 8, 16, 24, 32];
// How full the shelf is, by the numbers UEX has for it: 1 is empty, 7 as much as goes in.
const LEVELS = [[1, /^[o0]u[a-z] [o0][a-z] [s5][a-z]{2}[c(][a-z]$/i], [2, /^[vy]ery l[o0][wuv] inv/i], [3, /^l[o0][wuv] inv/i], [4, /^[mnh]e-?[do0g][il1|][uo][mnh] inv/i], [5, /^h[il1|]gh inv/i], [6, /^[vy]ery h[il1|]gh inv/i], [7, /^(?:[mn]ax|maximum|full) inv/i]];

const middle = (l) => l.y + l.h / 2;
const right = (l) => l.x + l.w;

/** Digits as they were read: { n, unsure }. An O can only be a nought. A letter that looks like two digits makes it `unsure`, and one that looks like none makes it null. */
function digits(text) {
  const read = text.replace(/[OoQD]/g, '0');
  const all = read.replace(/[Ss]/g, '5').replace(/[Il|i]/g, '1');
  if (!/^(?:0|[1-9]\d{0,2}(?:[,.]\d{3})*)$/.test(all)) return null; // a group of digits that is too short lost one
  return { n: Number(all.replace(/[,.]/g, '')), unsure: all !== read };
}
/** "27.5K" and "1.2M" are rounded: `about`. */
function amount(text) {
  const [, whole, part, by] = /^([\dOo]{1,3})(?:[.,]([\dOo]{1,2}))?([KM])$/.exec(text) ?? [];
  if (!by) return digits(text);
  const n = Number(`${whole}.${part ?? 0}`.replace(/[Oo]/g, '0'));
  return n > 0 ? { n: Math.round(n * (by === 'K' ? 1e3 : 1e6)), about: true, unsure: false } : null;
}

/**
 * "¤27,000/SCU" → { price, about, unsure } | null. The sign of the currency is read as any letter, as a digit, or not at all. So the price counts only when something stands there that can't be a digit,
 * and when the line is as wide as that many letters are: else a digit was lost with the sign, or the sign was taken for one.
 */
function priceOf(l, u) {
  const text = l.text.replace(/\s+/g, '');
  const [, sign, said] = /^([^\d.,]|0(?=[1-9]))([\dOoQDSsIl|i.,]+[KM]?)\/[s5]cu$/i.exec(text) ?? []; // no price begins with a nought, so that one is the sign
  if (!sign || /[SsIl|iBGZzbgq]/.test(sign)) return null;
  const got = amount(said);
  if (!got?.n || Math.abs(l.w / (LETTER * u) - text.length) > 0.7) return null;
  return { price: got.n, about: got.about === true, unsure: got.unsure || sign === '0' };
}
/** "1,050 SCU" → 1050. What was read with a letter for a digit doesn't count, and what is rounded doesn't either. */
function stockOf(l) {
  const got = digits(/^([\dOoQDSsIl|i.,]+) ?[s5]cu$/i.exec(l.text.trim().replace(/ ?([.,]) ?/g, '$1'))?.[1] ?? '');
  return got && !got.unsure ? got.n : null;
}
const levelOf = (l) => LEVELS.find(([, words]) => words.test(l.text.trim()))?.[0] ?? null;
// The words before INVENTORY are often lost. All letters are as wide as each other, so the gap tells how many there were. Only the numbers that one level alone has are here: four may be LOW or MAX, five HIGH or FULL.
const GAPS = { 7: 4, 9: 2, 10: 6 };
function levelByGap(l, x) {
  if (!/^[il1|]nvent[o0]ry$/i.test(l.text.trim())) return null;
  const letters = (l.x - x) / (l.w / 8.9) - 0.25; // the I stands in the middle of its place
  return Math.abs(letters - Math.round(letters)) < 0.35 ? GAPS[Math.round(letters)] ?? null : null;
}
/** The sizes of the boxes. Null as long as not each of them was read. */
function sizesOf(texts) {
  const all = texts.map((l) => l.text).join(' ').split(/[^\w]+/).filter(Boolean).map(Number);
  return all.length && all.every((n, i) => SIZES.includes(n) && (!i || n > all[i - 1])) ? all : null;
}

/**
 * Every card of the terminal for cargo that was read whole.
 * `identify(lines, { x, y })` finds the thing there, `{ id, raw }` or null. `sideOf(id)` says on which side alone shops ever had it: 'buy' when players only buy it, 'sell' when they only sell it, else null.
 *
 * Only the list of the shop counts. What the player has in their own ship says nothing about the shop, so without its heading nobody knows which list it is.
 * → { open, cards, area }. `open`: is it such a page. `area`: the place of the cards on the screen, null without any.
 * A card has  id, name       the thing, and its name as it was read
 *             price          aUEC for one SCU. `about`: rounded on the screen. `unsure`: a letter stood for a digit, so it counts only where it is the reported price
 *             scu            how much of it the shop has, on both sides. Null where raw ore stands without an amount: `identify` says `raw` for that
 *             side           'buy': the player pays that price. 'sell': the player gets it
 *             status         1 empty to 7 full, null when that was not made out
 *             sizes          of the boxes, null when not made out. The page may show sizes that can't be had, only dimmer, and that is not read: so nothing goes by them
 *             box            its place on the screen
 * A card without id, price or scu is left out, and all of them where the side is not clear. On the page stand the names of both sides, and which one is open only shows by its colour. So the goods tell:
 * all cards belong to the same side, and it is the one of those that shops have on one side only. If these don't agree, nobody knows.
 */
function readKiosk(lines, { identify, sideOf = () => null }) {
  const all = cardsIn(lines).filter((c) => c.mark && !c.slot && MARK.test(c.mark.text));
  const heading = lines.find((l) => SHOP.test(l.text.trim()));
  const marked = heading ? all.filter((c) => Math.abs(c.x - heading.x) < c.w * 0.1) : [];
  if (!marked.length) return { open: all.length > 0 || lines.some((l) => PAGE.test(l.text.trim())), cards: [], area: null };
  const units = marked.map((c) => c.w / WIDE).sort((a, b) => a - b);
  const u = units[units.length >> 1];
  const cards = marked.filter((c) => c.lines.length && c.whole).flatMap((c) => {
    const [name] = c.lines;
    const on = lines.filter((l) => !c.lines.includes(l) && l !== c.mark && l.x >= c.x - u && right(l) <= c.x + c.w + u && l.y >= c.y - u * 2 && l.y < c.mark.y + 9.8 * u);
    const beside = on.filter((l) => l.x > right(name) && right(l) > c.mark.x); // the amounts stand at the right end
    const label = beside.find((l) => LABEL.test(l.text) && Math.abs(middle(l) - middle(name)) < u * 2);
    const amounts = beside.filter((l) => /[s5]cu$/i.test(l.text) && !l.text.includes('/') && (label ? middle(l) > middle(label) + u && middle(l) < middle(label) + u * 4 : sameRow(l, name)));
    const under = beside.filter((l) => !amounts.includes(l) && middle(l) > middle(name) + u * 2 && right(l) > c.mark.x + 10 * u && middle(l) < c.mark.y - u && /cu$/i.test(l.text));
    const hit = identify(lines, { x: name.x + name.w / 2, y: middle(name) });
    if (!hit?.id || amounts.length > 1 || (!amounts.length && !hit.raw) || under.length !== 1) return [];
    const [got, scu] = [priceOf(under[0], u), amounts.length ? stockOf(amounts[0]) : null];
    if (!got || (scu === null && amounts.length)) return [];
    const level = on.filter((l) => middle(l) > middle(name) + u && middle(l) < c.mark.y - u && l.x - name.x > -u && (l.x - name.x < u || /^.nvent.ry$/i.test(l.text.trim()))); // further in, its first word is lost: "LOW" may have been "VERY LOW"
    const status = level.length === 1 ? levelOf(level[0]) ?? levelByGap(level[0], name.x) : null;
    if (status !== null && scu !== null && (status === 1) !== (scu === 0)) return []; // one of the two is wrong
    const sizes = sizesOf(on.filter((l) => l.y > c.mark.y + c.mark.h));
    return [{ id: hit.id, name: c.lines.map((l) => l.text).join(' '), ...got, scu, status, sizes, box: { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.w), h: Math.round(c.h) } }];
  });
  const sides = new Set(marked.filter((c) => c.lines.length).map((c) => { const [name] = c.lines; const id = identify(lines, { x: name.x + name.w / 2, y: middle(name) })?.id; return id ? sideOf(id) : null; }).filter(Boolean));
  const [side] = sides;
  const sure = sides.size === 1 ? cards.filter((c, _, all) => all.filter((o) => o.id === c.id).length === 1).map((c) => ({ ...c, side })) : [];
  return { open: true, cards: sure, area: sure.length ? around(sure.map((c) => c.box)) : null };
}
function around(boxes) {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  return { x, y, w: Math.max(...boxes.map(right)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}
/** Can these lines around the mouse be from such a page? */
const isKiosk = (lines) => lines.some((l) => MARK.test(l.text) || PAGE.test(l.text.trim()));

/**
 * What the looks at one page agree on. `usual(card)` is the reported price, null where nobody reported one.
 * see(cards) → the facts that are new by this look. Two looks in a row have to say the same price and the same stock, and three where the price is far from the reported one. How full the shelf is has to be the same twice too, else it stays open:
 * those two looks may have others between them that couldn't make it out. A look that misses the whole card says nothing against it either, but then it takes one more.
 */
function createWitness({ usual = () => null } = {}) {
  let last = new Map(); // id → { card, times, gap, levels }
  const taken = new Map();
  /** The level that at least two looks read, and more looks than any other. */
  const agreed = (levels) => { const [[level, most] = [], [, next] = []] = [...levels].sort((a, b) => b[1] - a[1]); return most >= 2 && most !== next ? level : null; };
  const same = (a, b) => ['price', 'about', 'scu', 'side'].every((key) => a[key] === b[key]) && (a.status === b.status || a.status === null || b.status === null);
  return {
    see(cards) {
      const seen = new Map();
      const fresh = [];
      for (const card of cards) {
        const before = last.get(card.id);
        const goesOn = before && same(before.card, card);
        const times = goesOn ? before.times + 1 : 1;
        const levels = goesOn || (before && ['price', 'scu', 'side'].every((key) => before.card[key] === card[key])) ? new Map(before.levels) : new Map(); // level → looks that said so
        if (card.status !== null) levels.set(card.status, (levels.get(card.status) ?? 0) + 1);
        seen.set(card.id, { card, times, gap: !!goesOn && before.gap, levels });
        const known = usual(card);
        if (card.unsure && card.price !== known) continue;
        const far = known && (card.price > known * FAR || card.price * FAR < known);
        if (times < (far ? 3 : 2) + (seen.get(card.id).gap ? 1 : 0)) continue;
        const { box, unsure, ...fact } = { ...card, status: agreed(levels) };
        const had = taken.get(card.id);
        if (had && same(had, fact) && (had.status !== null || fact.status === null)) continue;
        taken.set(card.id, fact);
        fresh.push(fact);
      }
      for (const [id, was] of last) if (!seen.has(id) && !was.missed) seen.set(id, { ...was, gap: true, missed: true });
      last = seen;
      return fresh;
    },
    /** Is there a card that one more look could settle? */
    waits: () => [...last].some(([id, { card }]) => !taken.has(id) || taken.get(id).status === null || !same(taken.get(id), card)),
  };
}

const NEXT = 3000; // between two looks at a page on which nothing is new
const SURE = 700; // before the look that has to say the same
const ENOUGH = 40; // looks in a row without news, then it waits until the mouse rests on the page again

/**
 * Looks at the terminal for cargo as long as it is open in the game. What the panel reads at the mouse gives the page away, and only then the whole page is read, `read(small)`, each second time in another size: the same misreading hardly comes back then.
 * `take(facts, { began, lines, area, first })` writes down what two looks agree on. `may`: is the game in front, and does the player want this. `signs`: do the lines at the mouse give such a page away. shops.js reads the shops for gear in the same way.
 */
function createKioskReader({ read, take, may, usual, signs = isKiosk, now = Date.now, next = NEXT, sure = SURE, enough = ENOUGH }) {
  let visit = null;
  /** One look that goes wrong ends the visit, else no kiosk would be looked at any more. The mouse starts the next one. */
  const look = (v) => step(v).catch((err) => { if (v === visit) visit = null; console.error('The kiosk could not be looked at:', err.message); });
  async function step(v) {
    const goes = () => { if (v === visit && may()) return true; if (v === visit) visit = null; return false; };
    if (!goes()) return;
    v.small = !v.small;
    const page = await Promise.resolve().then(() => read(v.small)).catch(() => null);
    if (!goes()) return;
    if (!page?.open) {
      if (v.gone) { visit = null; return; }
      v.gone = true; // one look can fail while the page moves
      v.timer = setTimeout(look, sure, v);
      return;
    }
    v.gone = false;
    const fresh = v.witness.see(page.cards);
    if (fresh.length) await Promise.resolve().then(() => take(fresh, { began: v.began, lines: page.lines ?? [], area: page.area })).catch((err) => console.error('What the kiosk said could not be noted:', err.message));
    if (!goes()) return;
    v.idle = fresh.length ? 0 : v.idle + 1;
    if (v.idle >= enough) { visit = null; return; }
    v.timer = setTimeout(look, (v.witness.waits() && v.idle < 6) || (!page.cards.length && v.idle < 20) ? sure : next, v);
  }
  return {
    /** Hears every reading at the mouse. */
    saw(lines) {
      if (visit || !signs(lines) || !may()) return;
      visit = { began: now(), witness: createWitness({ usual }), idle: 0, gone: false, small: true, timer: null };
      look(visit);
    },
    stop() { clearTimeout(visit?.timer); visit = null; },
    open: () => !!visit,
  };
}

module.exports = { digits, around, readKiosk, isKiosk, createWitness, createKioskReader, FAR };
