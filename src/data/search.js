'use strict';
const { norm, glue, closeTo } = require('./text');

const LONGEST = 200; // letters. Nobody asks more, and a pasted page would stop the helper for seconds
/** What somebody typed or pasted, as far as a question goes. Whatever takes words from the player reads them through this one, before norm() and everything else. */
const question = (text) => (typeof text === 'string' || typeof text === 'number' ? String(text).trim().slice(0, LONGEST) : '');
/** Its words as the names have them. */
const wordsIn = (text) => norm(question(text)).split(' ').filter(Boolean);

// What players call a thing where its name says something else.
const NICKNAMES = [
  [/\bcutty\b/, 'cutlass'], [/\bconnie\b/, 'constellation'], [/\bmsr\b/, 'mercury star runner'], [/\bhh\b/, 'hammerhead'],
  [/\b(?:qt|qd)(?: drive)?\b/, 'quantum drive'], [/\bjump drive\b/, 'jump module'], [/\bmed ?gun\b/, 'paramed'], [/\b(?:scope|optic)s?\b/, 'telescopic'], [/(\S) ammo\b/, '$1 cap'],
];
/** The words as typed, once more with the nicknames written out, and as one thing instead of many. The raw side of a metal is called "(Ore)" or "(Raw)", its refined side has no name of its own. */
function readings(q) {
  const [, raw, refined] = /^(?:raw (.+)|refined (.+))$/.exec(q) ?? [];
  return [...new Set([q, NICKNAMES.reduce((text, [nick, name]) => text.replace(nick, name), q), q.replace(/([a-z]{3})s\b/g, '$1'), ...(raw ? [`${raw} ore`, `${raw} raw`] : refined ? [refined] : [])])];
}

const ABOUT = 300; // no word of the name begins so, but what is known about the thing says it: its maker, its kind, its size. Below stands what has it in the middle of a word
const cut = new WeakMap(); // the name of a thing and what is known about it as lists of words: cutting them up took longer than all the rest
const wordsOf = (e) => cut.get(e) ?? cut.set(e, { name: e.key.split(' '), hay: e.hay.split(' '), flat: glue(e.key) }).get(e);
/** What was asked, cut up once for all the names it is held against. */
const cutUp = (q) => ({ q, words: q.split(' '), flat: glue(q), size: /\bsize (\d+)\b/.exec(q)?.[1] });
const starts = (list, w) => list.some((x) => x.startsWith(w) && (x === w || !/^\d+$/.test(w))); // a number has to stand there as it is
/** 0 where the name says nothing like it. The spaces between the words count only at first: "p4ar" is the P4-AR, "med pen" the MedPen. */
function score(e, { q, words, flat, size }) {
  if (e.key === q || e.also?.some((x) => x.key === q)) return 1000;
  const own = wordsOf(e);
  if (!own.flat.includes(flat) && !e.hay.includes(words[0]) && !e.key.includes(words[0])) return 0; // most of the names, so the rest is asked of few
  if (e.key.startsWith(`${q} `)) return 800;
  if (e.key.startsWith(q)) return 700;
  if (words.every((w) => own.name.includes(w))) return e.kind === 'ship' ? 810 : 690;
  if (words.every((w) => starts(own.name, w))) return e.kind === 'ship' ? 660 : 500;
  if (words.every((w) => starts(own.hay, w)) && (!size || String(e.size) === size)) return ABOUT;
  if (q.length > 2 && e.key.includes(q)) return 200;
  if (flat.length > 2 && own.flat.startsWith(flat)) return own.flat === flat ? 900 : 600;
  if (flat.length > 4 && own.flat.includes(flat)) return 150;
  return 0;
}

const AMMO = /\b(?:magazine|battery|refill|\d+ cap)\b/; // these carry the name of the weapon they are for
const SHOWS_A_SHIP = /\b(?:livery|paint|turret|flight blade|plushie|model|miniature|poster|kiddie ride|coin|trophy|schematic|t shirt)\b/; // and these the name of a ship
const hasPrice = (e) => (e.buy.length || e.sell.length ? 20 : e.cstoneSold ? 10 : 0);
/** Parts of one series go by their size: III, VI, IX, XII. */
const bySize = (a, b) => (a.size ?? 99) - (b.size ?? 99) || a.name.localeCompare(b.name);

/** Everything that has the words, the best first: { e, fits }, where `fits` says how well. `ships: false` leaves out the ships. */
function hitsFor(catalog, query, { kind = null, ships = true } = {}) {
  const q = norm(question(query));
  if (!q) return [];
  const asked = readings(q).map(cutUp);
  const ammoLast = !/\b(?:mag|batt|refill|cap|ammo)/.test(q);
  const shipFirst = !SHOWS_A_SHIP.test(q);
  const hits = [];
  for (const e of catalog.list) {
    if (kind ? e.kind !== kind : !ships && e.kind === 'ship') continue;
    let fits = 0;
    for (const one of asked) fits = Math.max(fits, score(e, one));
    if (fits) hits.push({ e, fits, rank: fits + hasPrice(e) - Math.min(e.key.length, 60) / 10 - (ammoLast && AMMO.test(e.key) ? 30 : 0) - (shipFirst && SHOWS_A_SHIP.test(e.key) ? 200 : 0) });
  }
  return hits.sort((a, b) => b.rank - a.rank || bySize(a.e, b.e));
}
const search = (catalog, query, { limit = 60, ...o } = {}) => hitsFor(catalog, query, o).slice(0, limit).map((h) => h.e);
/** The same by where the words stand: `named` has them at the beginning of words of the name, `about` also in the maker or the kind. Only where nobody has them there, `about` takes those that have them in the middle of a word. */
function searchNames(catalog, query, o) {
  const hits = hitsFor(catalog, query, o);
  const from = (least) => hits.filter((h) => h.fits >= least).map((h) => h.e);
  const about = from(ABOUT);
  return { named: from(ABOUT + 1), about: about.length ? about : from(0) };
}

/** For when nothing has the name: the names that are only a letter or two away. */
function nearest(catalog, query, { kind = null, limit = 8, ships = true } = {}) {
  const off = closeTo(question(query));
  const hits = catalog.list.filter((e) => (kind ? e.kind === kind : ships || e.kind !== 'ship')).map((e) => [off(e.key), e]).filter(([d]) => d != null).map(([d, e]) => [d * 10 - hasPrice(e) / 4 + e.key.length / 10, e]);
  return hits.sort((a, b) => a[0] - b[0] || bySize(a[1], b[1])).slice(0, limit).map((h) => h[1]);
}

/** For when no name comes close either: what fits with one of the words left out. The fewest hits say the most. */
function withoutOne(catalog, query, { kind = null, limit = 8, ships = true } = {}) {
  const words = wordsIn(query);
  // Whatever lacks two of the words fits whichever is left out, so it is looked at only once. What readings() turns into another word counts as there.
  const plain = words.filter((w) => !/^(?:raw|refined)$/.test(w) && !NICKNAMES.some(([nick]) => nick.source.includes(w))).map((w) => w.replace(/s$/, ''));
  const has = (e, w) => e.hay.includes(w) || wordsOf(e).flat.includes(w) || !!e.also?.some((x) => x.key.includes(w));
  const few = { list: catalog.list.filter((e) => { let lacks = 0; return plain.every((w) => has(e, w) || (lacks += 1) < 2); }) };
  const tries = words.map((_, i) => search(few, words.filter((w, j) => j !== i).join(' '), { kind, ships })).filter((hits) => hits.length);
  return tries.sort((a, b) => a.length - b.length)[0]?.slice(0, limit) ?? [];
}

// --- Keys and crimes ---
const SAME = new Map(Object.entries({ lmb: 'left mouse', rmb: 'right mouse', mmb: 'middle mouse', scroll: 'mouse wheel', mousewheel: 'mouse wheel', control: 'ctrl', escape: 'esc', return: 'enter', pgup: 'page up', pgdn: 'page down', ',': 'comma' }));
const SMALL = /^(?:a|an|the|my|i|do|how|to|of|for|is|what|which|key|keys|button)$/;
const BESIDE_A_KEY = /^(?:left|right|alt|ctrl|shift|numpad|press|hold|double|tap)$/;
const isKey = (word) => word.length === 1 || /^f\d+$/.test(word);
/** Longer words are found anywhere, so "lights" finds "Headlights"; short ones only where a word starts, and a letter only on its own, as in "class A". */
function says(text, word) {
  if (word.length > 3) return text.includes(word.length > 4 ? word.replace(/s$/, '') : word);
  return ` ${text.replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${word}${word.length === 1 ? ' ' : ''}`);
}

/** "Alt+N" is "alt" and "n". A plus sign on its own only means the key when nothing comes after it. "a" is a key too, but not in "land a ship". */
function askedFor(q) {
  const all = q.toLowerCase().split(/\s+|(?<=\S)\+(?=\S)/).filter((w, i, list) => w && (w !== '+' || i === list.length - 1)).flatMap((w) => (SAME.get(w) ?? w).split(' '));
  const real = all.filter((w) => !SMALL.test(w));
  return real.some((w) => !isKey(w) && !BESIDE_A_KEY.test(w)) ? real : all;
}

/** How far a row is from what was asked: first the key alone, then with others, then words in the action, then words around it. Null when it doesn't fit. */
function farFrom(row, words) {
  const action = row.action.toLowerCase();
  const rest = [row.action, row.note, row.group, row.called, row.how, row.device].filter(Boolean).join(' ').toLowerCase();
  const each = [row.keys, ...row.also].map((way) => {
    const names = way.join(' ').toLowerCase().split(' ');
    const left = words.filter((w) => !names.some((n) => (isKey(w) ? n === w : n.startsWith(w))));
    if (!left.length) return names.length - words.length;
    if (left.some(isKey)) return Infinity;
    return left.every((w) => says(action, w)) ? 10 : left.every((w) => says(rest, w)) ? 20 : Infinity;
  });
  const best = Math.min(...each);
  return best < Infinity ? best : null;
}

/** Finds keys by what they do ("landing gear"), by the key ("N", "F4") or by both ("alt n"), best first. */
function findKeys(rows, q) {
  const words = askedFor(question(q));
  if (!words.length) return rows;
  return rows.map((row) => ({ row, far: farFrom(row, words) })).filter((x) => x.far != null).sort((a, b) => a.far - b.far).map((x) => x.row);
}

const CRIMES = { felony: 'Felony', misdemeanor: 'Misdemeanor', impound: 'Ship taken away, impounded' };
/** What players say, and what the law says for it. */
const IN_LAW = [
  [/^(?:steal(?:s|ing)?|stolen?|thie(?:f|ves)|rob(?:s|b\w+)?)$/, ['theft', 'stolen']], [/^drugs?$/, ['controlled substance']], [/^smuggl/, ['trafficking', 'controlled substance', 'prohibited goods']],
  [/^jail/, ['prison']], [/^(?:shoot(?:s|ing)?|shot)$/, ['with a weapon']], [/^safe$/, ['armistice']],
];
/** Finds crimes by name, by what they are about ("murder") and by kind. */
function findCrimes(all, q) {
  const words = question(q).toLowerCase().split(/\s+/).filter(Boolean).map((w) => [w, ...(IN_LAW.find(([said]) => said.test(w))?.[1] ?? [])]);
  const text = (c) => [c.crime, c.aka, c.note, CRIMES[c.kind]].join(' ').toLowerCase();
  return all.filter((c) => { const its = text(c); return words.every((ways) => ways.some((w) => says(its, w))); });
}

module.exports = { search, searchNames, nearest, withoutOne, findKeys, findCrimes, question, wordsIn };
