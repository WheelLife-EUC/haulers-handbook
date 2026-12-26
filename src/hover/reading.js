'use strict';
// Rules about the words on screen: what is a name, an amount, a button.
const { ROMAN } = require('../data/text');

const words = (text) => new Set(text.split(' '));
const BUTTONS = words('inventory sell buy cargo storage personal local all back confirm cancel home map contracts access other');
// Interface words that are also item names somewhere in the data. Alone on a line they never mean an item.
const UI_WORDS = new Set([...BUTTONS, ...words('shield armor weapons helmet torso legs arms backpack undersuit components vehicle container utility systems paint module radar turret missile missiles consumables clothing'), 'missile rack', 'tractor beam']);
// What trade screens print beside a name.
const LABELS = words('stock demand supply inventory high low medium very max maximum full empty out of in no available price unit per value amount cost total quantity qty each');
const UNITS = words('scu uscu cscu auec uec');
// What the game prints before a name, such as "Pick up".
const PROMPTS = words('pick up take equip unequip inspect use hold press grab loot drop store open place carry attach detach stow f the a');
const NOISE = /\b\d[\d.,]*\s*(?:u?scu|cscu|auec|uec|x|%)?(?=\s|$)|\bx\s*\d+\b|\b(?:u?scu|cscu|auec)\b/gi;

/** Letters that screen reading mixes up become one letter. */
const fold = (w) => w.replace(/[i1|]/g, 'l').replace(/0/g, 'o').replace(/5/g, 's').replace(/8/g, 'b');

/** A line as words. `strict` words, such as sizes and roman numerals, tell items apart, so those may not differ. */
function tokens(text) {
  return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’‘`"“”]/g, '').replace(/([a-z0-9])[+*](?=\s|$)/g, '$1 plus').replace(/[^a-z0-9|]+/g, ' ').trim().split(' ').filter(Boolean)
    .map((raw) => ({ raw, f: fold(raw), strict: /\d/.test(raw) || !!ROMAN[raw] || /^[l|]{1,3}$/.test(raw) }));
}

const TAKEN_FOR = { 0: 'od', 1: 'ilt|', 2: 'z', 3: 'sb', 4: 'alzuoc', 5: 'sa', 6: 'sbg', 7: 'ilz', 8: 'sbg', 9: 'sg' }; // what the reader makes of a digit in small print, if it doesn't miss it
/** May it be the number `name` that was read as `raw`? A digit that was read as another digit does not count, for that is another thing. */
const mayBeRead = (raw, name) => new RegExp(`^${[...name].map((c) => (TAKEN_FOR[c] ? `[${c}${TAKEN_FOR[c]}]?` : c === '|' ? '\\|' : c)).join('')}$`).test(raw);

/** The text without amounts and units. A capital U is often read as "lJ" or "IJ", as in "12 SCIJ". */
const plain = (text) => text.replace(/[il1|]j/gi, 'U').replace(NOISE, (m) => (/[a-z%]/i.test(m) ? ' ' : m));

const isNumber = (t) => /^\d+$/.test(t.raw);
/** "9,900", "x4", "12 / 96 SCU", "4,138 alJEC" (a misread aUEC) or "HIGH INVENTORY". */
function isAmount(line) {
  if (/^[\dOoIl|SBZ.,]{1,3}$/.test(line.text)) return true; // a small count, where 10 is often read as "IO"
  if (/^\W*(?:x|a?uec|scu)?\W*\d/i.test(line.text) && line.text.replace(/[^a-z]/gi, '').length <= 5) return true;
  const t = tokens(line.text);
  return t.length > 0 && t.every((x) => LABELS.has(x.raw) || UNITS.has(x.raw) || isNumber(x));
}
/** Only buttons and headings, such as "BUY". */
const isButton = (line) => tokens(line.text).every((t) => UI_WORDS.has(t.raw));

/**
 * Words around a name that do not make it another item. Many names are another name plus a word, so anything else does. A magazine (`holds`) goes on with "(30 CAP)", which is often read as "130 CAPI", and "(8 CAP)" as "1B CAPI".
 * In a `title` everything after it is part of the name, for there is no amount in it: "Observer-Max" is not the "Observer".
 */
function mayRemain(before, after, holds = false, title = false) {
  const fine = (t, i, list) => isNumber(t) || UNITS.has(t.raw) || LABELS.has(t.raw) || BUTTONS.has(t.raw) || (t.raw === 'x' && [list[i - 1], list[i + 1]].some((n) => n && isNumber(n)));
  return after.every((t, i, list) => (!title && fine(t, i, list)) || (holds && /^(?:cap[il1|j]?|[\dbolisz|]{1,3})$/.test(t.raw))) && before.every((t, i, list) => fine(t, i, list) || PROMPTS.has(t.raw) || (t.raw.length === 1 && !t.strict)); // a letter alone is an icon, but two may be the start of a word
}

module.exports = { UI_WORDS, fold, tokens, plain, isAmount, isButton, mayRemain, mayBeRead };
