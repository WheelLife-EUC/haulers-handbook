'use strict';
const { distance } = require('../data/text');
const { UI_WORDS, tokens, plain, isAmount, isButton, mayRemain, mayBeRead } = require('./reading');
const { tall, inside, overlap, sameRow, inBand, aligned, gap, headOf, isParted, ownerOf, boxesIn, cardsIn, cardAt, ownBox, farBoxes, isCutOff, isBesideName } = require('./layout');

const MIN_SIMILARITY = 0.86;
const TIE = 0.03;
const STEP = 8; // pixels that count as the same distance
const REACH = 12; // a name counts only within this many text heights of the mouse
const BOX_REACH = 20; // an item's own box may open a little further away
const PACK = /^[a-z]{3}[/|l1]\w{1,2}[/|l1][a-d]\s+(?=\S)/i; // "Mil/3/A TS-2": a language pack that many players have says class, size and grade first
const PACK_LIKE = /^(?:c[il1]v|m[il1][lt1]|[il1]nd|sth|cmp)[/|l1fvnm,']\S{1,4}\s+(?=\S)/i; // the same misread, as "civmo Flood" or "Mit/VB DynaFlux"

const grams = (s) => { const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; };
const join = (list) => list.map((t) => t.f).join(' ');
/** Sizes and numerals tell items apart, so each one must be on both sides. */
function sameNumbers(a, b) {
  const has = (list, t) => list.some((x) => x.f === t.f);
  return a.every((t) => !t.strict || has(b, t)) && b.every((t) => !t.strict || has(a, t));
}

/** How many letters of `word` are missing in `text`, at the place where it fits best. */
function lettersOff(word, text) {
  let row = new Array(text.length + 1).fill(0);
  for (let i = 1; i <= word.length; i++) {
    const next = [i];
    for (let j = 1; j <= text.length; j++) next[j] = Math.min(row[j - 1] + (word[i - 1] === text[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1);
    row = next;
  }
  return Math.min(...row);
}
const EVEN = [(t) => t.f.replace(/t/g, 'l'), (t) => t.f.replace(/t/g, 'l').replace(/u/g, 'll'), (t) => (t.f.length === 2 ? t.f.replace(/[qd]/g, 'o') : t.f)]; // "Hull" is often read as "Hutt", "All" as "AU", and "QD" as "OD"
/** Is every word of the one in the other, but for one letter in three? A long name must not hide that a whole word is a different one. Spaces are often misread, so those don't count. Nor do numbers here: see sameNumbers. */
function sameWords(a, b) {
  const has = (list, others) => {
    const texts = EVEN.map((even) => others.map(even).join(''));
    return list.every((t) => t.strict || EVEN.some((even, i) => lettersOff(even(t), texts[i]) <= Math.floor(t.f.length / 3)));
  };
  return has(a, b) && has(b, a);
}
/** Is it read as it is written? The letters I and l and the number 1 look the same, and so do O and 0. */
const isToTheLetter = (read, name) => [read, name].map((list) => list.map((t) => t.raw.replace(/[i|1]/g, 'l').replace(/0/g, 'o')).join('')).every((s, _, [first]) => s === first);
/** Do they differ only in numbers that were hard to read? */
function sameButUnclear(read, name) {
  const numbers = name.filter((t) => t.strict);
  return sameWords(read.filter((t) => !numbers.some((n) => mayBeRead(t.raw, n.raw))), name) && numbers.every((n) => read.some((t) => mayBeRead(t.raw, n.raw))) && read.every((t) => !t.strict || numbers.some((n) => mayBeRead(t.raw, n.raw)));
}

/** Lines, plus each line joined with the one right below it, since long names wrap. */
function candidates(texts) {
  const real = texts.filter((l) => /[a-z]/i.test(l.text));
  const out = real.map((l) => ({ ...l, joined: false }));
  const second = texts.filter((l) => /[a-z]/i.test(l.text) || /^\(\w+\)$/.test(l.text)); // a name can end in "(02)"
  for (const a of real) {
    for (const b of second) {
      if (a === b || b.y <= a.y || b.y - (a.y + a.h) >= a.h * 0.9 || !aligned(a, b, a.h * 2)) continue;
      const x = Math.min(a.x, b.x);
      out.push({ text: `${a.text} ${b.text}`, x, y: a.y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: b.y + b.h - a.y, joined: true, first: a.text, cut: a.cut || b.cut });
    }
  }
  return out;
}

/** Finds known names in text read off the screen, and tells which one the mouse is on. An entry is `{ id, name, size }`, where `size` is what the game prints as "Size: 3", if it does. */
function createMatcher(entries) {
  const names = [];
  const index = new Map(); // two-letter piece -> name numbers
  const add = (id, name, holds, mark = null) => {
    const t = tokens(name);
    const text = join(t);
    if (text.length < 3 || UI_WORDS.has(t.map((x) => x.raw).join(' '))) return;
    const g = grams(text);
    const least = g.size - 2 * Math.floor((text.length * (1 - MIN_SIMILARITY)) / MIN_SIMILARITY + 1e-9); // so many of its pieces have to be there: each letter that is off costs two at most
    const n = names.push({ id, t, text, least, holds, mark }) - 1;
    for (const k of g) (index.get(k) ?? index.set(k, []).get(k)).push(n);
    const b = blur(t);
    (blurred.get(b) ?? blurred.set(b, new Set()).get(b)).add(text);
  };
  const blur = (list) => list.map((t) => (t.strict ? t.f.replace(/[369]/g, 's').replace(/4/g, 'l') : t.f)).join(' ');
  const blurred = new Map(); // names with digits that look like the same letter as one -> which they are
  /** "MSA Cannon": a letter was read for the digit in "M5A Cannon", and that may just as well be the 3 or the 6 of another one. */
  const isBlurred = (part, name) => part.some((t) => !t.strict && name.t.some((n) => n.strict && n.f === t.f)) && blurred.get(blur(name.t)).size > 1;
  const magazines = new Map(); // "Arclight Pistol Battery (30 Cap)" by what stands before the bracket, which the reader often gets wrong
  for (const e of entries) {
    add(e.id, e.name, false, e.size);
    const short = e.name.match(/^(.+?)\s*\(\d+ cap\)$/i)?.[1];
    if (short) (magazines.get(short) ?? magazines.set(short, []).get(short)).push(e.id);
  }
  for (const [short, ids] of magazines) if (ids.length === 1 && !entries.some((e) => e.name === short)) add(ids[0], short, true);
  /** Is it how a longer name ends? Then a letter or two before it may be the rest of that one: "AllStop" is often read as "A' Stop". */
  const isEnd = (text) => names.some((n) => n.text.length > text.length && n.text.endsWith(text) && n.text.at(-text.length - 1) !== ' ');
  /** Names that another one has with one more word of one or two letters inside, as "ROC Ore Pod" of "ROC-DS Ore Pod": where that word stands in it, and its size. Such a word is often misread or glued to the next. */
  const longer = new Map();
  for (const n of names) n.t.forEach((w, at) => {
    if (w.f.length > 2 || !at || at === n.t.length - 1) return;
    const text = join(n.t.filter((_, i) => i !== at));
    (longer.get(text) ?? longer.set(text, []).get(text)).push({ at, mark: n.mark });
  });
  /** Do the words on both sides of that place stand side by side in what was read? */
  const meet = (part, name, at) => part.some((t, i) => i && part[i - 1].f.endsWith(name[at - 1].f.slice(-2)) && t.f.startsWith(name[at].f.slice(0, 2)));
  const shared = new Uint16Array(names.length); // how many pieces of the line at hand each name has. All zero between lines

  /** `seam` is the word where the second of two joined lines starts. With `among` other words may stand around the name. */
  function namesIn(line, t, seam, among = false) {
    if (!t.length || t.length > 24) return [];
    const seen = [];
    for (const k of grams(join(t))) for (const n of index.get(k) ?? []) if (!shared[n]++) seen.push(n);
    const like = seen.filter((n) => shared[n] >= names[n].least);
    for (const n of seen) shared[n] = 0;
    const clear = [];
    const refused = []; // for their number alone
    for (const n of like) {
      const name = names[n];
      let best = null;
      for (let len = Math.max(1, name.t.length - 1); len <= name.t.length + 1; len++) {
        for (let i = 0; i + len <= t.length; i++) {
          if (line.joined && (i >= seam || i + len <= seam)) continue; // all in one of the two lines: that line speaks for itself
          const part = t.slice(i, i + len);
          const text = join(part);
          const longest = Math.max(text.length, name.text.length);
          const max = Math.floor(longest * (1 - MIN_SIMILARITY));
          const d = distance(text, name.text, max);
          if (d > max) continue;
          const sim = 1 - d / longest;
          if ((d > 0 && !sameNumbers(part, name.t)) || isBlurred(part, name)) { refused.push({ name, part, sim, from: i, to: i + len, len }); continue; }
          if (d > 0 && !sameWords(part, name.t)) continue;
          if (!best || sim > best.sim) best = { sim, from: i, to: i + len, read: text };
        }
      }
      if (!best || (name.text.length < 5 && best.sim < 1)) continue;
      if (best.from && /^[a-z|]{1,2}$/.test(t[best.from - 1].raw) && isEnd(name.text)) continue;
      if (among || mayRemain(t.slice(0, best.from), t.slice(best.to), name.holds, line.title)) clear.push({ id: name.id, ...best, len: best.to - best.from, line, text: name.text, t: name.t, mark: name.mark });
    }
    const inDoubt = (a) => a.sim < 1 && longer.get(a.text)?.some((l) => (line.told == null || l.mark === line.told) && !meet(t.slice(a.from, a.to), a.t, l.at));
    const doubts = clear.filter(inDoubt);
    const found = clear.filter((a) => !doubts.some((d) => d.from < a.to && d.to > a.from && d.sim >= a.sim));
    const isPart = (a) => found.some((b) => b !== a && b.from <= a.from && b.to >= a.to && b.len > a.len); // of a longer name
    const isGuess = (a) => a.sim < 1 && refused.some((r) => r.name.id !== a.id && r.from === a.from && r.len === a.len && r.sim >= a.sim); // the number of another one is no further from what was read
    const sure = found.filter((a) => !isPart(a) && !isGuess(a));
    if (line.told == null) return sure;
    const fits = refused.filter((r) => r.name.mark === line.told && mayRemain(t.slice(0, r.from), t.slice(r.to), r.name.holds, line.title));
    if (sure.length) {
      // The name says one thing and the size another. If the name was read to the letter, it is right, unless one that is nearly the same has that size.
      const another = (a) => fits.some((r) => sameWords(r.part, r.name.t)) || names.some((n) => n.mark === line.told && n.id !== a.id && n.text.startsWith(`${a.text} `));
      return sure.filter((a) => a.mark === line.told || (isToTheLetter(t.slice(a.from, a.to), a.t) && (a.mark == null || !another(a))));
    }
    return [...found.filter((a) => !isPart(a) && a.mark === line.told), ...fits.filter((r) => sameButUnclear(r.part, r.name.t)).map(({ name, part, ...r }) => ({ id: name.id, ...r, line, text: name.text, t: name.t, mark: name.mark }))];
  }

  /** First the line as it stands, since some names hold amounts ("1 SCU"), then without its amounts. */
  function matchLine(line) {
    const [text, first] = [line.text, line.first ?? ''].map((s) => s.replace(PACK, ''));
    const found = namesIn(line, tokens(text), line.joined ? tokens(first).length : 0);
    const short = plain(text);
    return found.length || short === text ? found : namesIn(line, tokens(short), line.joined ? tokens(plain(first)).length : 0);
  }

  const readable = (lines) => lines.filter((l) => l.text && /[a-z0-9]/i.test(l.text));
  /** Does it read like two different things? */
  const isTwin = (x, hits) => hits.some((h) => h.id !== x.id && h.line === x.line && h.len === x.len && h.from === x.from && x.sim - h.sim < TIE && !(x.sim === 1 && h.sim < 1));
  const found = ({ id, sim, line: { x, y, w, h } }) => ({ id, score: sim, box: { x, y, w, h } });
  const around = (hit, { x, y, w, h }) => ({ ...found(hit), box: { x, y, w, h, own: true } });
  const nameOf = ({ lines }) => lines.map((l) => l.text).join(' ').replace(PACK, '');
  /**
   * The one thing that the lines of a name say together. If a line may be missing, only when no longer name starts like this, or ends like this for one above.
   * `told` is the size that is printed with it: that tells which number was misread in "MSA Cannon". `sized` is false where a part would have such a line and none is there.
   */
  function titled({ lines, whole, headless = false, told = null, sized = true }) {
    if (!lines.length) return null;
    const [x, y] = [Math.min(...lines.map((l) => l.x)), lines[0].y];
    const line = { text: nameOf({ lines }), title: true, told, joined: false, x, y, w: Math.max(...lines.map((l) => l.x + l.w)) - x, h: Math.max(...lines.map((l) => l.y + l.h)) - y };
    const read = matchLine(line);
    const hits = (read.length ? read : matchLine({ ...line, text: line.text.replace(PACK_LIKE, '') })).sort((a, b) => b.len - a.len || b.sim - a.sim);
    const [best] = hits;
    if (!best || isTwin(best, hits) || (headless && names.some((n) => n.id !== best.id && n.text.endsWith(` ${best.text}`)))) return null;
    const starts = [best.text, join(tokens(line.text))]; // "CONSTRUCTION MATERIAL" is found as "Construction Materials", but another name may begin like that
    return (whole && (sized || best.mark == null)) || !names.some((n) => n.id !== best.id && starts.some((s) => n.text.startsWith(`${s} `))) ? best : null;
  }
  /** The number in "Size: 3". In small print it is often read as a letter: a 5 as "S", a 1 as "I" and a 0 as "O". */
  function sizeIn(below) {
    const n = below.find((l) => /^s[il1|]ze\b/i.test(l.text))?.text.match(/^\S+ ?[:;.,]? ?([\doils|]{1,2})$/i)?.[1];
    return n ? Number(n.toLowerCase().replace(/o/g, 0).replace(/[il|]/g, 1).replace(/s/g, 5)) : null;
  }
  const isSize = (l) => /^s[il1|][zrt]e\b/i.test(l.text);
  /** What the text of an item's box calls it, if that is the title but for a letter or two that were misread there. */
  function toldBelow(box) {
    const title = tokens(nameOf(box));
    const said = box.below.flatMap((line, i) => namesIn(line, tokens([line, box.below[i + 1]].filter(Boolean).map((l) => l.text).join(' ')), 0, true));
    const same = said.filter((h) => h.sim === 1 && sameNumbers(title, h.t) && distance(join(title), h.text, 2) <= (h.text.length < 12 ? 1 : 2));
    return new Set(same.map((h) => h.id)).size === 1 ? same[0] : null;
  }

  /** Is it in the column of the names on a shop's list, whose frame may hide how it goes on, or on a card whose own name was not made out? */
  const mayGoOn = (l, cards) => cards.some(({ mark, lines: [first], ...c }) => (mark ? !first && gap(c, { x: l.x + l.w, y: l.y + l.h / 2 }) === 0 : first && l.x > c.x && l.x < first.x + l.h && l.x + l.w > first.x));
  /** Names that don't stand on a card, where only the name in full counts, nor at the edge of what was read. Where a name may go on out of sight, a line that another name begins like says nothing. */
  function elsewhere(cards, hits) {
    const isStart = (h) => [h.text, h.read].some((s) => names.some((n) => n.id !== h.id && n.text.startsWith(`${s} `))); // "CONSTRUCTION MATERIAL" is found as "Construction Materials"
    const halves = new Set(hits.filter((h) => mayGoOn(h.line, cards) && isStart(h)).map((h) => h.line));
    return hits.filter((h) => !h.line.cut && !halves.has(h.line) && !cards.some((c) => c.lines.some((l) => overlap(l, h.line))));
  }

  return {
    /** The thing whose own box the game shows, wherever the mouse is. `title` is what stands there, also if nothing is known by that name (`id` is null then). Null without such a box. */
    own(lines) {
      const box = ownBox(readable(lines));
      if (!box) return null;
      const hit = (box.rest.length ? null : titled({ ...box, told: sizeIn(box.below), sized: box.below.some(isSize) })) ?? toldBelow(box);
      return { id: hit?.id ?? null, score: hit?.sim ?? null, title: [box.lines.map((l) => l.text).join(' '), ...box.rest.map((l) => l.text)].join(' … '), box: { x: box.x, y: box.y, w: box.w, h: box.h } };
    },
    /** Every known name that is plainly there, the nearest to the mouse first. Not what the player wears, which the inventory describes beside the things in it. */
    all(lines, cursor) {
      const worn = farBoxes(readable(lines), cursor, true);
      const texts = readable(lines).filter((l) => !worn.has(l));
      const cards = cardsIn(texts);
      const hits = [...elsewhere(cards, candidates(texts).flatMap(matchLine)), ...cards.map(titled).filter(Boolean)];
      const free = texts.filter((l) => !isButton(l) && !hits.some((h) => inside(l, h.line)));
      const kept = [];
      for (const h of [...hits].sort((a, b) => b.len - a.len || b.sim - a.sim || a.line.joined - b.line.joined)) {
        if (!kept.some((k) => overlap(k.line, h.line)) && !isTwin(h, hits) && !free.some((l) => isCutOff(h.line, l, texts))) kept.push(h);
      }
      kept.sort((a, b) => gap(a.line, cursor) - gap(b.line, cursor));
      return kept.filter((h, i) => kept.findIndex((k) => k.id === h.id) === i).map(found);
    },
    /**
     * The thing the mouse is on, or null. Null is the safe answer: a wrong price is worse than none.
     * `box` is where its name stands, or with `own` all that the game shows about it, which has to stay in view: its card with the price and the button, or a row with its amounts.
     */
    match(lines, cursor) {
      const far = farBoxes(readable(lines), cursor);
      const texts = readable(lines).filter((l) => !far.has(l));
      const cards = cardsIn(texts);
      const on = cardAt(cards, cursor);
      if (on) { const hit = titled(on); return hit && around(hit, on); }
      const hits = elsewhere(cards, candidates(texts).flatMap(matchLine));
      if (!hits.length) return null;
      const away = (h) => Math.round(gap(h.line, cursor) / STEP);
      // Nearest first. A joined line comes first only when it says more than the single line did.
      const near = [...hits].sort((a, b) => away(a) - away(b) || b.len - a.len || b.sim - a.sim || a.line.joined - b.line.joined);
      const nameOn = (l) => l && near.filter((h) => inside(l, h.line)).sort((a, b) => b.len - a.len || b.sim - a.sim)[0];
      const isName = (l) => hits.some((h) => inside(l, h.line));
      const free = texts.filter((l) => !isName(l) && !isButton(l)).sort((a, b) => gap(a, cursor) - gap(b, cursor));
      const other = free[0]; // the nearest text that is not a known name
      const otherGap = other ? gap(other, cursor) : Infinity;

      if (texts.some((l) => isButton(l) && !isName(l) && gap(l, cursor) === 0)) return null;
      const row = inTableRow();
      const answer = row ?? inOwnBox() ?? atMouse() ?? (gap(near[0].line, cursor) <= otherGap + STEP / 2 ? nearest() : throughOther());
      if (!answer || isBeside(answer.line) || free.some((l) => isCutOff(answer.line, l, texts)) || isTwin(answer, hits)) return null;
      return row ? around(row, rowOf(row.line)) : found(answer);

      /** Right of the column of a shop's list that the mouse is in: that is the chosen thing, and the mouse is on a card whose name the list's frame hides. */
      function isBeside(l) { return cards.some((c) => !c.mark && c.lines.length && cursor.x > c.x && cursor.x < c.x + c.w && l.x > c.x + c.w); }

      /** From the name to the amounts at the end of its row, and the small print under it. */
      function rowOf(l) { return { x: l.x, y: l.y, w: Math.max(...free.filter((a) => isAmount(a) && sameRow(l, a)).map((a) => a.x + a.w)) - l.x, h: l.h * 3 }; }

      /** Between a name and the amounts at the end of its row. */
      function inTableRow() {
        if (other && otherGap < STEP / 2 && !isAmount(other)) return null; // on something it cannot read
        const row = near.filter((h) => !h.line.joined && inBand(h.line, cursor) && cursor.x >= h.line.x && free.some((l) => isAmount(l) && sameRow(h.line, l) && l.x + l.w >= cursor.x && !headOf(l, texts) && !isParted(h.line, l, free)));
        return row.sort((a, b) => b.line.x - a.line.x || b.len - a.len || b.sim - a.sim)[0] ?? null;
      }
      /** The mouse rests on a picture and the item's own box has opened beside it. */
      function inOwnBox() {
        const box = boxesIn(texts).filter((b) => isName(b.title)).sort((a, b) => gap(a, cursor) - gap(b, cursor))[0];
        if (!box || gap(box, cursor) > BOX_REACH * box.title.h) return null;
        const nearer = texts.some((l) => !inside(l, box) && !isAmount(l) && !isButton(l) && gap(l, cursor) <= gap(box, cursor));
        return nearer ? null : nameOn(box.title);
      }
      /** The game's small box opens at the mouse, right below it. On a grid of pictures a number may be nearer, or a picture that was taken for huge letters. */
      function atMouse() {
        const { line } = near[0];
        const [right, down] = [line.x - cursor.x, line.y - cursor.y].map((d) => d / tall(line));
        return right > 0.5 && right < 4 && down > 0.5 && down < 4 && other && (isAmount(other) || other.h > line.h * 4) ? nearest() : null;
      }
      function nearest() {
        const top = near[0];
        if (gap(top.line, cursor) > REACH * tall(top.line)) return null;
        // In a list a name stands at the top of its part, so what is above it is still the part of the name before, also if all that was read there is the small print beside it.
        const before = [...near.filter((h) => h.id !== top.id).map((h) => h.line), ...cards.flatMap((c) => c.lines), ...texts.filter(isBesideName)];
        if (top.line.y - cursor.y > tall(top.line) && before.some((l) => l.y + l.h < cursor.y && Math.abs(l.x - top.line.x) < tall(top.line) * 1.1)) return null;
        // And what stands well under it is the next part of that list.
        if (texts.some((l) => !isAmount(l) && Math.abs(l.x - top.line.x) < tall(top.line) * 1.1 && l.y - (top.line.y + top.line.h) > tall(top.line) * 1.2 && l.y - l.h / 2 < cursor.y)) return null;
        const between = away(top) > 0 && near.some((h) => h.id !== top.id && away(h) - away(top) <= 1 && !overlap(h.line, top.line));
        return between ? null : top;
      }
      /** The mouse is on an amount or on small text: whose is it? */
      function throughOther() {
        const on = isAmount(other) ? inBand(other, cursor) || otherGap < other.h * 0.75 : otherGap < other.h * 2;
        return (on && nameOn(ownerOf(other, texts, isName))) || null;
      }
    },
  };
}

module.exports = { createMatcher };
