'use strict';
// What is wrong on a page of the window whoever made it, read off the page that test/page.cjs opened: for pages-all.test.js and for whoever walks through all pages.
//   const { faults, links } = require('./faults.cjs'); faults(page) gives [['junk', '… undefined …'], …], links(page) gives [[address, name, words around it, where], …]
const { words } = require('./page.cjs');

const JUNK = /undefined|\bnull\b|\bNaN\b|\[object|\bInfinity\b|=>|function ?\(|\bfalse\b|\btrue\b(?! (?:to scale|shapes))/;
/** What this window never says, and what it says instead. The texts of the game itself (names of jobs and places, briefings) are left alone: see `theirs`. */
const NEVER = [
  [/per SCU|for each SCU/i, 'for 1 SCU'], [/\breputation\b/i, 'points'], [/\brep\b(?!,)/, 'points'], [/jump tunnel/i, 'one jump away'], [/Take it back/, 'Undo'], [/\bType it in\b/, 'Tell me'], [/rank-?up/i, 'a rank higher'], [/\bTrack\b/, 'Add to goals'], [/\bPin (?:this|it)\b|\bOverlay\b/i, 'Show it over the game'],
  [/\bPress 4\b/, 'Hold 4'], [/\b(?:1[3-9]|2[0-3]):[0-5]\d\b/, 'a clock of 12 hours'], [/\bRecent(?:ly)?\b/, 'Looked at last'], [/[\u2014\u00b7]/, 'no long dash, no middle dot'], [/\bLoading\b(?! (?:dock|area|bay|costs|and unloading|ramp))/, 'on their way'], [/\bsuccessfully\b|\bplease\b|\bsorry\b|\boops\b/i, 'plain words'],
  [/\s[,.;:!?](?:\s|$)/, 'no space before a sign'], [/\.\.(?!\.)|,,|\b(the|a|to|of|in|and|is) \1\b/i, 'one word twice'], [/(?:^|\s)0 (?:aUEC|SCU|min|points)\b/, 'zero: is it known?'], [/\b1 (?:places|shops|jobs|days|hours|months|jumps|points|minutes|ships|steps|things|SCUs)\b/, 'one, not several'],
  [/\ban (?=[bcdfgjklmnpqrstvwxyz][a-z])(?!hour|heir|honest)/, 'a, not an'], [/\ba (?=[aeio][a-z])(?!one\b|once\b)/, 'an, not a'],
];
const theirs = '.theirs, .briefing, .term, h1, h2, h3, .name'; // names that come from the game are no words of ours
const text = (el) => words(el, true);

/** Everything on the page that leads somewhere, without going there: [address, name, the words around it, 'list' | 'card' | ''].
 *  base: the module parts/base.mjs, which the page was drawn with. */
function links(root, base) {
  const got = []; const { go } = base.doors;
  for (const a of root.querySelectorAll('a[href="#"]')) {
    let to = null; base.doors.go = (x) => { to = x; }; let failed = null; try { a.click(); } catch (err) { failed = err.message; } finally { base.doors.go = go; }
    if (to || failed) got.push([to, text(a).slice(0, 80), text(a.closest('li, tr, .card, section') ?? a).slice(0, 260), a.closest('.list') ? 'list' : a.closest('.card') ? 'card' : '', failed]);
  }
  return got;
}

const INLINE = new Set(['b', 'span', 'small', 'em', 'i', 'a', 'kbd', 'strong', 'q', 'cite', 'time', 'abbr', 'label']); const inline = (el) => INLINE.has(el.localName) || el.matches('button.link'); // what stands in a line leaves no gap of its own
/** The words that stand there without the names of the game. */
function ours(root) { const out = []; const go = (n) => { if (n.nodeType === 3) { out.push(n.data); return; } if (!n.checkVisibility() || n.matches(theirs)) { out.push(' | '); return; } const own = !inline(n); if (own) out.push(' | '); for (const k of n.childNodes) go(k); if (own) out.push(' | '); }; go(root); return out.join('').replace(/[\s\u00a0]+/g, ' ').replace(/(?:\| ){2,}/g, '| '); }

const NUMBER = /^~?-?[\d,.]*\d[\d,.]*$/;
/** Prices without an age beside them: a number with "aUEC" whose card, row or answer says neither how old it is, nor that it is rough, nor where it comes from. */
function ageless(root) {
  const out = []; const SAYS = /\b(?:old|ago|today|yesterday|days?|hours?|h|weeks?|months?|usual(?:ly)?|about|rough|report|reports|profit|pays?|paid|costs? you|you have|short|money|fee|fine|reward|sum|together|altogether|worked out|from the contract|in \d+ min|left over|to go|goal|now|after|deposit)\b|~/i;
  const JOB = /\b(?:jobs?|contracts?|claims?|open to you|not known yet|one step away|only once|haul|SCU, fits)\b/i; // what a job pays or a claim costs comes from the game's own data and has no age
  for (const small of root.querySelectorAll('small, span, b')) {
    if (small.children.length || !/^aUEC\b/.test(small.textContent.trim()) || !small.checkVisibility() || [...small.parentElement.children].some((x) => x.localName === 'input')) continue; /* the unit beside a field is no price */ const row = small.closest('li, tr, .row, .answer, .card, .block, .tile, .fact, .third, dd') ?? small.parentElement; const said = text(row).replace(text(small), '');
    const near = row.closest('.card, .block, .answer') ?? row; if (!SAYS.test(text(row)) && ![row, near].some((x) => x.querySelector('.age, .dot')) && !JOB.test(text(near))) out.push(said.slice(0, 120));
  }
  return out;
}

/** All that is wrong with the page that is open. more: { own: true } also looks at the words of the page. */
function faults(page) {
  const root = page.root; if (!root) return page.waits ? [] : [['nothing', 'the page is empty']]; const out = []; const say = (kind, what) => out.push([kind, what.replace(/\s+/g, ' ').slice(0, 300)]);
  const pop = root.ownerDocument.querySelector('.pop:popover-open');
  for (const el of [root, pop].filter(Boolean)) {
    const all = text(el); const junk = JUNK.exec(all); if (junk) say('junk', all.slice(Math.max(0, junk.index - 50), junk.index + 60));
    const all2 = ours(el); const joined = all2.replace(/ ?\| ?/g, ''); for (const [no, yes] of NEVER) { const said = yes.startsWith('no space') ? joined : all2; const m = no.exec(said); if (m) say('words', `"${said.slice(Math.max(0, m.index - 40), m.index + 50)}" (${yes})`); } // a comma behind a key or a link stands in an element of its own
  }
  for (const b of root.querySelectorAll('.broken')) say('broken', text(b));
  const shown = (css) => root.querySelectorAll(css).filter((x) => x.checkVisibility());
  const heads = shown('h1:not([aria-level]), [aria-level="1"]'); if (heads.length !== 1) say('h1', `${heads.length} headings of the first order: ${heads.map(text).join(' | ')}`);
  const mains = shown('.main'); if (mains.length > 1) say('main', `${mains.length} main buttons: ${mains.map(text).join(' | ')}`);
  for (const x of root.querySelectorAll('a[href], button, input, [role="tab"], [role="switch"], [role="radio"]')) if (!x.getAttribute('aria-label') && !text(x) && !x.closest('label')) say('nameless', `${x.localName}.${x.className} in "${text(x.parentElement).slice(0, 60)}"`);
  for (const x of root.querySelectorAll('input')) if (/search/i.test(`${x.getAttribute('type')} ${x.placeholder}`)) say('own search', x.placeholder);
  if (!page.title) say('title', 'no title');
  for (const what of ageless(root)) say('ageless', what);
  // a frame around nothing: a card, a block or a cell without a word and without a picture
  for (const x of shown('.card, .block, .tile, td, dd')) if (!text(x) && !x.querySelector('svg, img, input, [style], .bar, i') && !(x.localName === 'td' && x.closest('tr').querySelector('button, a[href]'))) say('empty', `${x.localName}.${x.className} in "${text(x.closest('table, .columns') ?? root).slice(0, 60)}"`);
  return out;
}
/** How many words one has to read, as frame/page.mjs counts them (that one asks the real window what is folded). */
const LATER = '.list li:nth-child(n + 5), tbody tr:nth-child(n + 5), .bars li:nth-child(n + 7), .ranges li:nth-child(n + 7), .unseen, [hidden], .hint, .toasts, svg';
function count(root) { let n = 0; const go = (el) => { if (!el.checkVisibility() || el.matches(LATER)) return; for (const k of el.childNodes) if (k.nodeType === 3) n += k.data.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length; else go(k); }; go(root); return n; }
module.exports = { faults, links, count, ageless, ours, text, NUMBER };
