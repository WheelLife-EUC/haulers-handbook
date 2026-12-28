// What find() of the service answers, as one sees it: the card of a sure answer, what stands at the end of a row, and the words for nothing found. The drop-down of the search (frame/search.mjs) and the page "All results" draw the same. Owner: builder "search".
import { address, age, and, ASK, ball, card, crate, h, hasBall, keys, link, links, note, num, onlyIn, percent, pick, press, sign, some, start, steps, tag, thing, thingOf, toggle, when, who, withKeys } from '../parts/index.mjs';

const [OWN, UNSOLD] = ['Your ship', 'No sell reports']; // two lines of the service that are more than a line here: a mark at the name, and the words in the place of the price
const list = (x) => (Array.isArray(x) ? x.filter((k) => k != null && k !== false && k !== '') : []);

/** What was typed, in quotes, and not longer than one can take in at a glance. */
export const quoted = (text) => { const all = String(text ?? '').trim().replace(/\s+/g, ' '); return `"${all.length > 48 ? `${all.slice(0, 46).trim()}…` : all}"`; };
/** What the sum is for: "for 1 SCU", "aUEC for 2". */
const unit = (p) => (p.per ? `for 1 ${p.per}` : p.count > 1 ? `aUEC for ${num(p.count)}` : 'aUEC');
/** "at Orison", "here in Area 18", "at Endgame in Pyro". A gate has its system in its name; somebody who has not said where he is starts in Stanton. */
export const at = (p, home = null) => (!p.place ? '' : p.here ? `${p.shop ? `at ${p.shop}, ` : ''}here in ${p.place}` : `at ${p.shop ? `${p.shop}, ` : ''}${p.place}${p.system && p.system !== (home ?? 'Stanton') && !p.place.includes(`(${p.system})`) ? ` in ${p.system}` : ''}`);
const large = (p, home) => [h('p.big', h('small', `${p.label} `), num(p.price), h('small', ` ${unit(p)}`)), h('p.aged', h('span', at(p, home)), age(p))];
const small = (p, home) => h('p.aged', h('span', `${p.label} `, h('b', num(p.price)), p.per || p.count > 1 ? ` ${unit(p).replace('aUEC ', '')}` : '', ` ${at(p, home)}`), age(p));

/** Settings that are changed right in their answer. Those with yes and no are a switch. */
const CORNERS = [['top-left', 'Top left'], ['top-right', 'Top right'], ['bottom-left', 'Bottom left'], ['bottom-right', 'Bottom right']];
const CHOICES = { letters: [1, 1.25, 1.5].map((n) => [n, percent(n)]), panelLetters: [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], panelCorner: [['', 'Beside the thing'], ...CORNERS], stripCorner: CORNERS };
function control({ name, setting = null, crime = null }, { call, size }) {
  if (crime && !crime.live) return h('div', h('p.quiet', crime.value == null ? ASK.crime.words : 'Not right? Pick yours.'), pick({ about: 'Your CrimeStat', look: 'numbers', key: 'your crimestat', value: crime.value, rows: [0, 1, 2, 3, 4, 5].map((n) => ({ value: n, words: String(n) })), onpick: (n) => call('setCrime', n) }));
  if (!setting) return null; const { key, value } = setting; const put = (v) => call('setSettings', { [key]: v });
  if (typeof value === 'boolean') return toggle({ words: [h('span.unseen', `${name}: `), value ? 'On' : 'Off'], on: value, onturn: put, key: `set ${key}` });
  const letters = key === 'letters'; // how large they are says the window: 0 in the settings leaves it to the screen, and what the screen can't hold is refused
  return CHOICES[key] ? pick({ about: name, key: `set ${key}`, value: letters ? size || value || 1 : value, rows: CHOICES[key].map(([v, words]) => ({ value: v, words })), onpick: letters ? (v) => call('letters', v * 100) : put }) : null;
}

/** What a sure answer says, from its name to its last line. What a thing brings stands large, a new one costs small: whoever has found a gun must not take the price of a new one for what it is worth. */
function told(c, { home, level, wrong, ...tools }) {
  const lines = list(c.lines).filter((x) => x !== OWN && x !== UNSOLD); const prices = list(c.prices).filter((p) => p.price != null); const things = c.kind === 'thing';
  const low = prices[0]?.label === 'New' && !/^Buy /.test(c.name); const first = low ? null : prices[0];
  const sums = [list(c.lines).includes(UNSOLD) && h('p.says', UNSOLD), first && large(first, home), prices.filter((p) => p !== first).map((p) => small(p, home))];
  const text = c.kind === 'key' ? h('p', { only: 'narrow' }, keys(c.keys.join(' + '), { size: 40, how: lines[0] })) : c.kind === 'fix' || (c.kind === 'answer' && lines.length > 1) ? steps({ look: 'short', about: 'The first steps', key: 'first steps', rows: lines.map((title) => ({ title })) }) : lines.map((x) => h('p', withKeys(x)));
  return [
    h(`h${level}`, who({ name: c.name, sub: c.sub === 'You' ? null : c.sub, tags: [list(c.lines).includes(OWN) && tag('your ship'), c.illegal && tag('illegal', { sign: 'forbidden', tone: 'bad' })], end: some(c.slip) && h('small.quiet', c.slip) })),
    ...(things ? [sums, text] : [text, sums]), control(c, tools), wrong && note({ sign: 'warn', tone: 'care', words: wrong }), c.kind === 'key' && list(c.also).length > 0 && h('p.quiet', 'or ', list(c.also).map((k, i) => [i > 0 && ', ', keys([k].flat().join(' + '))])), c.at > 0 && h('p.quiet', `Looked up at ${when(c.at)}`),
  ];
}

/** Which tab of All results a sure answer belongs to: cargo, gear or ships. '' for what is no thing. */
export const kindOf = (c) => (c?.kind !== 'thing' ? '' : /^commodity\|/.test(c.id ?? '') || /^Cargo/.test(c.sub ?? '') ? 'cargo' : / SCU$/.test(c.sub ?? '') || /(ship|fighter|bomber|tank)$/i.test(c.sub ?? '') || ['ships', 'myship'].includes(c.go && address(c.go)[0]) ? 'ships' : 'gear');

/** What fills the right side of its card: the ball of the place, a drawing of the thing, the key itself. null for what has no picture: a page, a setting, a word, a company. */
function seen(c) {
  const inside = {
    key: () => { const all = c.keys.join(' + '); return keys(all, { size: all.length > 5 ? 40 : 96, how: list(c.lines)[0] }); },
    place: () => { const names = [c.name, ...String(c.sub ?? '').split(/,| on | of | in | near /).slice(1)].map((x) => x.trim()); return ball(names.find(hasBall) ?? names.at(1) ?? names[0], 184); },
    thing: () => (kindOf(c) === 'cargo' ? crate(184) : thing(thingOf({ kind: kindOf(c) === 'ships' ? 'ship' : 'item', line: c.sub ?? '', name: c.name.replace(/^(Sell|Buy|Craft|Rent) /, '') }))),
    number: () => thing('rock'), ship: () => thing('ship'), part: () => thing(/gun|turret|missile/i.test(c.name) ? 'gun' : /^Which ship/.test(c.name) ? 'ship' : 'part'),
  };
  inside.body = inside.place; const it = inside[c.kind]?.();
  return it ? h('div.likeness.fills', { 'aria-hidden': 'true' }, it) : null;
}

/**
 * The card of a sure answer: words, a picture of it at the right, where it leads on.
 * home: the star system the player is in, call: asks the service, for the settings that are changed right here, wrong: why that did not work, size: how large the letters are now. first({ words, go }) draws the button that Enter presses, lead(go) opens the ways beside it.
 * everywhere(): is behind "Look everywhere", where Guide me has kept the answer in the own star system although another one pays more.
 */
export function sure(c, { home = null, call = () => {}, size = null, wrong = null, level = 2, first, lead, everywhere } = {}) {
  const more = list(c.more); const only = guided(c);
  const it = card({ side: seen(c), parts: [told(c, { home, call, size, wrong, level }), (c.go || more.length > 0) && h('div.ways', c.go && first({ words: c.label ?? 'Open it', go: c.go }), links(more.map((m) => ({ words: m.label, go: lead ? () => lead(m.go) : m.go })))), only && note({ sign: 'helmet', key: 'only here', words: only, buttons: [{ words: 'Look everywhere', go: everywhere }] })] });
  it.setAttribute('role', 'presentation'); // between an option and its list only a group may stand, else a screen reader is told of a button that is never marked
  return h('section.sure', { role: 'group', ear: 'The answer' }, it);
}
/** "Only Stanton, because Guide me is on", or nothing where the answer would be the same without it. */
const guided = (c) => (typeof c.guided === 'string' ? onlyIn(c.guided) : '');
/** The same in one sentence, for the ear: "Arclight Pistol. Personal weapon. Shops pay 430 at Terra Gateway. Where to sell it". */
export const aloud = (c) => [c.name, c.sub, c.slip, ...list(c.prices).filter((p) => p.price != null).map((p) => `${p.label} ${num(p.price)}${p.place ? ` at ${p.shop ? `${p.shop}, ` : ''}${p.place}` : ''}`), ...list(c.lines), guided(c), c.label].filter(Boolean).join('. ');

/** Screens whose answer Guide me changes. After "Look everywhere" whatever leads there tells them so: the page has to say the same as the card or the row that was pressed. */
const GUIDED = new Set(['sell', 'jobs', 'mine', 'myship', 'parts', 'ships', 'gear', 'blueprints', 'progress', 'places', 'search']);
export const anywhere = (to) => { const [screen, params] = address(to); return [screen, GUIDED.has(screen) ? { ...params, everywhere: true } : params]; };
/** The same for everything an answer of find() leads to. */
export const widened = (found) => JSON.parse(JSON.stringify(found), (key, to) => ((key === 'go' || key === 'more') && (to?.screen || typeof to?.[0] === 'string') ? anywhere(to) : to));

/** The marks at the name of a row, and what it is without them. */
export const marked = (r) => ({ marks: [r.sub === 'your ship' && tag('your ship'), r.tag && tag(r.tag, /illegal/i.test(r.tag) ? { sign: 'forbidden', tone: 'bad' } : {})].filter(Boolean), what: r.sub === 'your ship' ? null : r.sub });

/**
 * One find as a row of 44 px: its name, marks, what it is, and at the end a price with its age, a key, or a few words such as "No sell reports".
 * r: a row of find(), or { name, sub, sign, go }. make(go, options, …what stands in it) makes the press, because in the drop-down it is an option that the arrow keys mark.
 */
const plain = (go, options, ...kids) => press('.hit', { go, ...options }, kids);
export function hit(r, make = plain) {
  const { marks, what } = marked(r); const key = `find ${r.group ?? ''} ${r.id ?? r.name}`;
  const end = r.keys?.length ? h('span.brings', keys(r.keys.join(' + '))) : r.price == null ? some(r.label) && h('span.brings.quiet', r.label)
    : [h('small.quiet', r.label), h('span.sum', h('b', num(r.price)), r.per && h('small', ` for 1 ${r.per}`)), h('span.old', age(r.updatedAt, { how: 'row' }))];
  return make(r.go, { key }, h('span.what', r.sign && sign(r.sign, { size: 18 }), h('b', r.name), marks.map((m) => [' ', m]), some(what) && [' ', h('small', what)]), end);
}
/** The last row of a group, for the rest of it: "Show 7 more" unfolds it here, "See all 113" (without make) leads to where all of it stands. */
export const rest = (words, go, make = null) => (make ?? plain)(go, { key: `find ${words}`, class: 'as-more' }, sign(make ? 'chevron' : 'right', { size: 18 }), h('span', words));
/** Finds of one kind, the name of the kind at their left. level: the name is a heading of that level, else it is only the name of the group. */
export const batch = (name, rows, { level = null } = {}) => { const all = list(rows); return all.length > 0 && h('section.batch', { role: level ? null : 'group', ear: name }, level ? h(`h${level}`, name) : h('p', { 'aria-hidden': 'true' }, name), h('div', all)); };

/** The lists without which something can't be found, each in one word of the player. */
const NEEDED = { things: ['uexCommodityPrices', 'uexItemPrices'], places: ['uexCities', 'uexStations', 'uexOutposts'], jobs: ['wikiMissions'] };
/** What can't be found yet, from sources() of the service: { which: 'things, places and jobs', blind: no thing can be found, coming: they are on their way }, or null when all is there. */
export function lacking(sources) {
  const all = list(sources); const words = Object.keys(NEEDED).filter((word) => all.some((s) => NEEDED[word].includes(s.name) && s.savedAt == null));
  return words.length ? { which: and(words), blind: words.includes('things'), coming: all.some((s) => s.loading) } : null;
}
/** Says that in the drop-down, which covers the line of the frame, with again() behind the button. half: it stands under the words of nothing(), which have said the rest. */
export function waits({ which, coming, again }, half = false) {
  if (!coming) return note({ sign: 'warn', tone: 'care', words: half ? 'The data could not be loaded.' : `${start(which)} can't be found yet: the data could not be loaded.`, buttons: [{ words: 'Try again', go: again }] });
  const words = `${start(which)} can be found in about half a minute.`; return half ? h('p.quiet', words) : note({ sign: 'clock', words });
}
/** The same on a page: the line of the frame above it says that they are on their way or why they never came, and has the button. */
export const yet = ({ which, coming }, half = false) => h('p.quiet', coming ? `${start(which)} can be found as soon as they are loaded.` : half ? 'Pages, settings, keys and help can.' : `${start(which)} can't be found yet.`);
/** Nobody can say that nothing has the name as long as the lists of things are not there. */
export const nothing = (typed, late = null) => (!late?.blind ? `Nothing is called ${quoted(typed)}` : late.coming ? 'The lists are on their way' : `${start(late.which)} can't be found yet`);
/** Nothing has the name: the words for it, and where one gets on. line: what the open page says to that. fresh: somebody who has told nothing yet is led to Guide me first. late: lacking() with again(), and without things only what works without them is offered. level: it is the heading of a page. lead as for sure(). */
export function lost({ typed, line = null, fresh = false, late = null, level = null, first, lead }) {
  const [guide, wrong, sell, jobs, keys] = [['Guide me', ['guide', {}]], ['Something went wrong?', ['help', {}]], ['Sell what I have', ['sell', { tab: 'have' }]], ['Jobs', ['jobs', {}]], ['Keys', ['help', { tab: 'keys' }]]];
  const [one, ...next] = late?.blind ? (fresh ? [guide, wrong, keys] : [wrong, guide, keys]) : [...(fresh ? [guide] : []), wrong, sell, jobs, keys];
  return [h(level ? `h${level}.t28` : 'p.t28', nothing(typed, late)), late?.blind ? (level ? yet : waits)(late, true) : h('p.quiet', line ?? 'Try one word of it, or say what you want to do.'), h('div.ways', first({ words: one[0], go: one[1] }), next.map(([words, go]) => link({ words, go: lead ? () => lead(go) : go })))];
}
