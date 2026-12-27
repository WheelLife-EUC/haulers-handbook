// What every look says in the same words.
import { h } from '../lib/dom.mjs';
import { num } from '../lib/format.mjs';
import { room } from '../lib/price.mjs';
import { howOld, eyed } from '../parts/say.mjs';

/** A name may break between its words, but not at a hyphen, and "Mk IV" stays together. Each stylesheet keeps a `whole` word in one line. */
export const joined = (name) => name.split(/(\bMk [IVX\d]+\S*|\S*-\S+)/).map((x, i) => (i % 2 ? h('span.whole', x) : x));

/** How old a report is, counted as in the window: "5 h ago", "1 day ago". One that is too old to trust reads "3 months old", and a price of their own "you saw it 5 min ago". */
export const aged = ({ updatedAt, old }, now) => { const text = `${eyed(updatedAt) ? 'you saw it ' : ''}${howOld(updatedAt, 'ago', now)}`; return old ? text.replace(/ago$/, 'old') : text; };

/** The same after a `word` that speaks against the place: "full now", "sold out 2 days ago", "full, you saw it now". */
export const since = (word, o, now) => `${word}${eyed(o.updatedAt) ? ',' : ''} ${aged({ ...o, old: false }, now).replace('just now', 'now')}`;

/** What a shop still takes. The age of its report stands beside it, so nobody knows whether it is full "now". */
export const takes = (o) => room(o)?.replace(/ now$/, '');

/** A job of the game's old list has most likely left the game. Its card is headed with that. */
export const isGone = (c) => /^You will probably not find/.test(c.says);
const low = (text) => (/^[A-Z][a-z]* /.test(text) ? text[0].toLowerCase() + text.slice(1) : text);
/** Whether the player can do a job: { state: 'yes', 'maybe' or 'no', text }. The first line of its card. */
export const verdict = (c) => c.warn ?? { state: { yes: 'yes', no: 'no' }[c.can] ?? 'maybe', text: c.says };
/** The same for a row of a list, where there is no room for the reason. */
export const brief = (c) => (!c.warn || c.can === 'no' || c.warn.state === 'yes' ? c.says : c.warn.state === 'no' ? 'Not with your ship' : 'Something to check first');
/** What else stands in the way behind the first reason, in one sentence. */
export function alsoOf({ warn }) {
  const [one, ...more] = warn?.also ?? [];
  return one ? `${/^Not known: /.test(one) ? one.replace('Not', 'Also not') : `Also: ${low(one)}`}${more.length ? `, and ${more.length} more` : ''}.` : null;
}
/** What is in the way of a job besides what its card is headed with. Nobody shall read the same twice, or take something else for the reason that it is gone. */
export function besides(c) {
  if (c.warn) return [c.warn.do, alsoOf(c)].filter(Boolean).join(' ') || null;
  if (c.can === 'yes' || !c.miss || !isGone(c)) return c.can === 'yes' ? null : c.miss;
  if (/^probably no longer in the game/.test(c.miss)) return null;
  return c.miss.replace(/ and (\d+) more things?$/, (_, n) => (n > 1 ? ` and ${n - 1} more thing${n > 2 ? 's' : ''}` : '')); // one of these is that it is gone
}

/** "Bring a tractor beam" says what such a sentence is about, but not all of it if that also names a place or what they want, or asks for help, for supplies or for so much room. */
export const saysMore = (sentence) => /\b(at|to|from|across|through) [A-Z]|\b(source|pick up|fuel|ammo|backup|crew|team|pilots|combat|outlaws|security|support)\b|\d SCU(,| cargo\.)/.test(sentence);

/** What a job pays, in its parts: "About", from, to, the unit. */
export const PAY = /^(About )?([\d,]+)(?: to ([\d,]+))? (.+)$/;
/** Whether a row of a list has a number. A list without any names no unit. */
export const hasNumber = (c) => (c.kind === 'mission' ? PAY.test(c.pay) : c.sell?.length > 0 || !!c.buy);

const PLAIN = { DPS: 'Damage a second', 'DPS over 60s': 'Damage a second, over a minute' };
/** The numbers of a thing, each with its label. */
export const statsOf = (c) => (c.stats ?? []).filter((s) => s.value != null).map((s) => [PLAIN[s.label] ?? s.label, `${typeof s.value === 'number' ? num(s.value) : s.value}${s.unit ?? ''}`]);

/** What was read off a page and written down, as a label and its value. Any other line is a remark, and there is only the line. */
export const written = (text) => (/^[\d,]+ aUEC$/.test(text) ? ['Money', text] : text.match(/^(CrimeStat) (\d)$|^(.+?): (.+)$/)?.slice(1).filter(Boolean) ?? [text]);
export const TAKE_BACK = "Wrong? Take it back in the helper's window, under Progress, About you.";
