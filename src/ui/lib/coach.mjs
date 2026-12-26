// Small pieces of the "Guide me" screen: keys to press, rows of choices, the list of ships, pay, and where a text comes from.
import { h } from './dom.mjs';
import { num, minutes } from './format.mjs';
import { call, go } from './nav.mjs';
import { link, list, outLink } from './parts.mjs';

// --- Keys ---
const HOW = /^(?:(?:press|hold) and (?:hold|release)|double[- ](?:tap|press)|hold|tap|press)(?: down)?\s+/i;
const BETWEEN = /\s*\+\s*|\s+\/\s+|\s*,\s*(?:then\s+)?|\s+(?:then|or|and)\s+/i;
const ROW = /^(?:[A-Z0-9] )+[A-Z0-9]$/; // "W A S D"
const glue = (text) => { const t = text.trim(); return t === '/' ? 'or' : t.startsWith(',') ? 'then' : t; };

function stretch(text) {
  const [how = ''] = HOW.exec(text) ?? [];
  const rest = text.slice(how.length);
  const { 0: between = '', index: end = rest.length } = BETWEEN.exec(rest) ?? {};
  const name = rest.slice(0, end).trim();
  const keys = ROW.test(name) ? name.split(' ') : [name].filter(Boolean);
  return [how && { word: how.trim() }, ...keys.map((key) => (key === 'release' ? { word: key } : { key })), between && { word: glue(between) }, ...(between ? stretch(rest.slice(end + between.length)) : [])].filter(Boolean);
}
/** "Hold Left Alt + N" in pieces, so that each key can be drawn as one: [{ word: 'Hold' }, { key: 'Left Alt' }, { word: '+' }, { key: 'N' }]. */
export const keyParts = (text) => String(text ?? '').split(/\(([^)]*)\)/).flatMap((part, i) => (i % 2 ? [{ word: part }] : stretch(part.trim())));
export const keyCaps = (text) => h('span.combo', keyParts(text).map((p) => (p.key ? h('kbd', p.key) : h('span', p.word))));
export const keyList = (keys) => (keys.length ? h('ul.caps', keys.map((k) => h('li', keyCaps(k.keys), h('span', k.action)))) : null);

const safe = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const AFTER = /(?:^|[\s(])(?:press|hold|tap|release|with|use|or|and|then|keys?)\s(?:[A-Z0-9], )*$/i; // what stands before a letter that is a key, and not the word "I" or "A". In a row, "W, A, S and D", it stands before the first
/** Where a sentence names one of these keys: [{ text }, { keys: 'Left Alt + N' }, …]. */
export function findKeys(text, keys) {
  const names = [...new Set(keys.map((k) => k.keys.replace(HOW, '')).flatMap((k) => [k, ...keyParts(k).map((p) => p.key)]))].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length) return [{ text }];
  const parts = [];
  let from = 0;
  for (const { 0: found, index } of text.matchAll(new RegExp(`(?<![\\w-])(?:${names.map(safe).join('|')})(?![\\w-])`, 'gi'))) {
    if (found.length === 1 && !(names.includes(found) && AFTER.test(text.slice(0, index)))) continue;
    parts.push({ text: text.slice(from, index) }, { keys: found });
    from = index + found.length;
  }
  return [...parts, { text: text.slice(from) }].filter((p) => p.keys || p.text);
}
/** Steps to follow, with each key that is named in them drawn as a key. */
export const todo = (texts, keys = []) => h('ol.todo', texts.map((t) => h('li', h('span', findKeys(t, keys).map((p) => (p.keys ? keyCaps(p.keys) : p.text))))));
/** The keys that the steps don't name themselves. Of two keys for one thing, "A / D", a sentence may also name each on its own. */
export const otherKeys = (texts, keys) => keys.filter(({ keys: k }) => {
  const named = (parts) => parts.flatMap((p) => p.keys?.toLowerCase() ?? p.key?.toLowerCase() ?? []);
  const name = k.replace(HOW, '').toLowerCase();
  const each = k.includes('+') ? [name] : named(keyParts(k)); // keys pressed together count only together
  return !texts.some((t) => { const said = named(findKeys(t, [{ keys: k }])); return said.includes(name) || each.every((key) => said.includes(key)); });
});

// --- Answers ---
/** A row of choices that saves at once. Pressing a chosen one again takes it back, so every question can stay open; with `must` one always stays chosen. */
export function choices(label, options, value, save, { several = false, must = false } = {}) {
  const has = (v) => (several ? value.includes(v) : value === v);
  const press = (v) => { value = several ? (has(v) ? value.filter((x) => x !== v) : [...value, v]) : has(v) && !must ? null : v; paint(); return save(value); };
  const row = h('div.choices', { role: 'group', 'aria-label': label }, options.map(([v, text]) => h('button', { type: 'button', onclick: () => press(v) }, text)));
  const paint = () => options.forEach(([v], i) => row.children[i].setAttribute('aria-pressed', String(has(v))));
  paint();
  return row;
}

/** All ships that fly, with those people start with first. */
export async function shipPick(label, shipId, save) {
  const { rows } = await call('ships', {});
  const [first, others] = [true, false].map((is) => rows.filter((s) => (s.flying || s.id === shipId) && s.roles.includes('starter') === is));
  const group = (name, ships) => h('optgroup', { label: name }, ships.map((s) => h('option', { value: s.id, selected: s.id === shipId }, s.name)));
  return h('select', { 'aria-label': label, onchange: (e) => save(e.target.value || null) }, h('option', { value: '' }, 'Not picked'), group('Often a first ship', first), group('All other ships', others));
}

const GROUPED = /^\d{1,3}(?:[.,]\d{3})+$/;
/** What players type for money: "12,500", "12 500 aUEC", "65k", "1.2m". Null when it is no amount. */
export function readMoney(text) {
  const [, digits, unit] = /^(\d+(?:[.,]\d+)*)(k|m)?$/.exec(String(text ?? '').toLowerCase().replace(/auec|[\s']/g, '')) ?? [];
  if (!digits) return null;
  const n = Number(!unit && GROUPED.test(digits) ? digits.replace(/[.,]/g, '') : digits.replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * ({ k: 1e3, m: 1e6 }[unit] ?? 1)) : null;
}

// --- Words around numbers ---
const range = (low, high) => (low === high ? num(low) : `${num(low)} to ${num(high)}`);
export const month = (date) => (date ? new Date(`${date}T12:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : null);
/** Who says what the jobs themselves pay. */
const fromJobs = (p) => (p.about ? `Worked out from the job's time and difficulty, the way the game does it. ${p.rough ? 'For jobs of this kind players have seen from half to double of that. ' : ''}The contract in the game shows the exact sum.` : 'This is the pay these jobs list.');
const SAID = { 'player reports': 'Players reported this', 'official help': 'The official help page names this' };
/** Pay in the pieces the screen needs: is it a worked-out sum, how much, for what, and who says so. */
export const payWords = (p) => (p ? {
  about: !!p.about, much: range(p.low, p.high), per: p.from === 'jobs' ? 'for one job' : p.per === 'round' ? 'a round' : 'an hour',
  from: p.from === 'jobs' ? fromJobs(p) : `${SAID[p.from] ?? 'Worked out from prices'}${p.date ? ` in ${month(p.date)}` : ''}`,
} : null);
/** Pay per hour in the middle of the range, to put ways in order. */
export const hourly = (w) => (w.pays ? ((w.pays.low + w.pays.high) / 2) * (w.pays.per === 'round' ? 60 / Math.max(w.minutes, 1) : 1) : null);
export const about = (m) => (m ? `about ${minutes(m)}` : null);
/** The first sentence of a text, without its full stop. The name of a job in quotes may have stops of its own. */
export const inShort = (text) => /^(?:"[^"]*"|.)*?(?=\. |$)/.exec(text)[0];
/** Texts one after the other as sentences, each with its full stop. */
export const sentences = (texts) => texts.map((t) => t.trim().replace(/[^.!?]$/, '$&.')).join(' ');
/** A sentence that goes on after other words: "It worked when" + "You see the hangar." */
export const goingOn = (text) => text.replace(/^(?:You(?:'re|'ve|r)?|The|An?|It|There|Nothing|Nobody|Both|All|Every|One|No|At|In|On|This|That)\b/, (w) => w.toLowerCase());

// --- Where a text comes from ---
const OLD = 270 * 86400000;
/** What to say about a text nobody can vouch for. */
export function doubt(sources, sure, now = Date.now()) {
  if (sure !== 'low') return null;
  const newest = Math.max(...sources.map((s) => (s.date ? Date.parse(s.date) : 0)));
  return now - newest > OLD ? 'This may be out of date.' : 'Players disagree on this.';
}
export const credit = (sources, sure) => h('p.credit', sure === 'low' && h('b.unsure', `${doubt(sources, sure)} `), 'From ', list(sources.map((s) => h('span', outLink(s.title.replace(/^Guide:/, ''), s.url), s.date && ` (${month(s.date)})`))));

const OPENS = {
  search: ['Open Items and cargo', 'See the item'], trade: ['Open Trade routes'], ships: ['Open Ships', 'See the ship'], blueprints: ['Open Blueprints', 'See the blueprint'], mining: ['Open Mining'], salvage: ['Open Salvage'],
  missions: ['See the jobs', 'See the job'], reputation: ['Open Reputation'], goals: ['Open Goals', 'See the goal'], places: ['Open Places', 'See the place'], keys: ['See all the keys'], guides: ['Open Guides', 'Read the guide'],
};
/** A pointer to the screen that helps with something. */
export const goThere = (to, text = null) => (to ? link(text ?? OPENS[to.screen]?.[to.params?.id != null ? 1 : 0] ?? OPENS[to.screen]?.[0] ?? 'Open it', () => go(to.screen, to.params ?? {})) : null);

const finds = (word) => new RegExp(`(?<![\\w-])${safe(word)}s?(?![\\w-])`, word === word.toUpperCase() ? '' : 'i');
/** Which of the explained words a text uses, so that a step can say what they mean. "ASOP" alone counts for "ASOP terminal" too. */
export const wordsIn = (text, rows) => rows.filter((r) => [r.title, ...(r.title.match(/\b[A-Z]{3,}\b/g) ?? [])].some((w) => finds(w).test(text)));
