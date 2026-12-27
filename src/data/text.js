'use strict';
const ROMAN = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12,
  xiii: 13, xiv: 14, xv: 15, xvi: 16, xvii: 17, xviii: 18, xix: 19, xx: 20,
};

/** Lower case, no accents or punctuation, roman numerals as digits. */
function norm(text) {
  return String(text ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’‘`"“”]/g, '')
    .replace(/([a-z0-9])\+(?=\s|$)/g, '$1 plus') // "Synergy" and "Synergy+" are two different parts
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (Object.hasOwn(ROMAN, w) ? String(ROMAN[w]) : w))
    .join(' ');
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const letter = (n) => (n <= 0x10ffff ? String.fromCodePoint(n) : ''); // a number beyond the last letter there is
function decodeHtml(text) {
  return String(text)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => letter(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => letter(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

// Names the game never shows: stand-ins, and file codes such as "mining_laser_gama_hyun_s1".
const isPlaceholder = (text) => !text || /PLACEHOLDER|^<.*>$|^@|^(?:PH - )?[a-z0-9]+_\S*$/i.test(text);

/** The name as written, or null where the data holds a blank for the game to fill in, or nothing at all. */
const realName = (text) => (isPlaceholder(text) || /^~|^n\/a$/i.test(text) ? null : text);

// The sites write a few makers in two ways, and put a word there where nobody is named.
const MAKERS = { 'Associated Sciences & Development': 'Associated Science & Development', Behring: 'Behring Applied Technology', 'Esperia Incorporation': 'Esperia' };
/** A maker under the one name the helper uses, or null. */
function makerName(text) {
  const name = realName(decodeHtml(text ?? '').replace(/^PH /, '').replace(/ and /g, ' & ').trim());
  return !name || /^(?:unknown|consumable)$/i.test(name) ? null : MAKERS[name] ?? name;
}

/** What the game's own map calls the two stations UEX lists by their long names, and the one whose clinic jobs name instead of it. */
const CALLED = { 'Green Imperial Housing Exchange': 'Grim HEX', 'Green Imperial Medical': 'Grim HEX', 'Checkmate Station': 'Checkmate' };
const called = (name) => CALLED[name] ?? name;
/** The other names of a place. */
const alsoCalled = (name) => Object.keys(CALLED).filter((long) => CALLED[long] === name);

/** How many letters to change, add or take away to get from one word to the other. Past `max` the exact number doesn't matter. */
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

const glue = (text) => text.replace(/ /g, '');
/** How many letters of a typed word may be wrong. Model numbers and very short words have to be right. */
const slack = (w) => (/\d/.test(w) || w.length < 4 ? 0 : w.length > 7 ? 2 : 1);
const sorted = (w) => [...w].sort().join('');
/** For what somebody typed: how far a name is from it, or null when one of the words is something else. Letters may be wrong, swapped ("galdius") or left out ("blk"). */
function closeTo(query) {
  const words = norm(query).split(' ').filter(Boolean).map((w) => ({ w, max: slack(w), letters: sorted(w), short: w.length > 2 && !/\d/.test(w) ? new RegExp(`^${[...w].join('.{0,2}')}.?$`) : null }));
  const away = ({ w, max, letters, short }, x) => {
    if (x.startsWith(w)) return 0;
    const d = distance(w, x, max);
    if (d <= max) return d;
    return max && x.length === w.length && sorted(x) === letters ? 1 : short?.test(x) ? 2 : Infinity;
  };
  return (name) => {
    const own = name.split(' ');
    let off = words.length ? 0 : null;
    for (const w of words) { off += Math.min(...own.map((x) => away(w, x))); if (off === Infinity) return null; }
    return off;
  };
}

module.exports = { norm, decodeHtml, isPlaceholder, realName, makerName, called, alsoCalled, distance, glue, closeTo, ROMAN };
