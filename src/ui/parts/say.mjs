// Numbers, times, places and money in words. Every function here gives text and nothing else, so tests need no window. What gives elements stands in words.mjs.
const MIN = 60000; const HOUR = 60 * MIN; const DAY = 24 * HOUR;
let fixed = null;
/** The time every age and every "in 9 min" is counted from. Tests and the gallery set it to the moment their data was taken. */
export const now = () => fixed ?? Date.now();
export const setNow = (ms) => { fixed = ms; };

// --- Numbers ---
/** 14,845 and 0.35: decimals only below 100, at most two, and a true minus. What is very small keeps two digits that count, 0.043, and never becomes 0. Nothing for what is not a number. */
export function num(n) {
  if ((typeof n !== 'number' && typeof n !== 'string') || String(n).trim() === '' || !Number.isFinite(Number(n))) return '';
  const x = Number(n) + 0; const size = Math.abs(x);
  return x.toLocaleString('en-US', size > 0 && size < 0.1 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: size < 100 ? 2 : 0 }).replace('-', '\u2212');
}
/** ~518,000: worked out, or rough. From 1,000 on to the nearest hundred, from 100,000 on to the nearest thousand; rough(302250, 1) keeps every digit. */
export const rough = (n, step = Math.abs(n) >= 100000 ? 1000 : Math.abs(n) >= 1000 ? 100 : 1) => (num(n) ? `~${num(Math.round(n / step) * step || n)}` : '');
/** "86,250 to 103,500", or one number when both are the same. about: "~86,250 to 103,500". */
export const range = (low, high, { about = false } = {}) => { const [a, b] = [num(low), num(high)]; return a || b ? `${about ? '~' : ''}${!a || !b || a === b ? a || b : `${a} to ${b}`}` : ''; };
/** +24,000 or −1,200. */
export const signed = (n) => (n > 0 ? `+${num(n)}` : num(n));
/** "24,000 more" or "31,200 less", held against something else; what follows it as the second word: difference(24000, 'for your 12 SCU'). Nothing at all when it is the same. about: "~476,000 more". */
export const difference = (by, what = '', { about = false } = {}) => (num(by) && Number(by) !== 0 ? `${about ? rough(Math.abs(by)) : num(Math.abs(by))} ${by > 0 ? 'more' : 'less'}${what ? ` ${what}` : ''}` : '');
/** 45%, from a share of 1. Never 0% or 100% for what is only nearly so. */
export function percent(share) {
  if (typeof share !== 'number' || !Number.isFinite(share)) return '';
  const x = Math.abs(share) * 100; const round = x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
  return `${share < 0 ? '\u2212' : ''}${x > 0 && round === 0 ? 'under 0.1' : num(x < 100 && round >= 100 ? 99 : x > 100 && round <= 100 ? 101 : round)}%`;
}
/** "45% less resistance" out of −0.45, "35% more instability" out of 0.35. */
export const effect = (share, what = '') => (share && percent(share) ? `${percent(Math.abs(share))} ${share < 0 ? 'less' : 'more'}${what ? ` ${what}` : ''}` : '');
/** "3 places", "1 place". */
export const plural = (count, one, many = `${one}s`) => (num(count) ? `${num(count)} ${Number(count) === 1 ? one : many}` : '');
/** Room in liters out of what the lists of the game write, millionths of an SCU: "13 liters". One SCU is 1,953 liters. */
export const liters = (store) => (num(store) === '' ? '' : plural(Math.round(store * 1.953 / 1000), 'liter'));
const FEW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** Up to ten as a word: few(1) "one", few(2, true) "Two" at the start of a sentence, few(14) "14". */
export const few = (count, first = false) => { const word = FEW[count] ?? num(count); return first ? start(word) : word; };
/** 1st, 2nd, 3rd, 9th. */
export const ordinal = (count) => (num(count) ? `${num(count)}${{ one: 'st', two: 'nd', few: 'rd', other: 'th' }[new Intl.PluralRules('en-US', { type: 'ordinal' }).select(Number(count))]}` : '');
const ODDS = [[3, 20], [3, 10], [2, 5], [1, 2], [3, 5], [2, 3], [3, 4], [4, 5], [9, 10]]; // what one says; else 1 in so many
/** "1 in 6", "2 in 5", "3 in 20" out of a chance between 0 and 1: the closest of what one would say, the smaller one between two. of 'all' for a part of many things: "nearly all", "none" in place of "nearly always", "never". */
export function odds(chance, { of = null } = {}) {
  if (chance == null || !Number.isFinite(Number(chance))) return UNKNOWN.often;
  const all = of === 'all'; if (chance <= 0) return all ? 'none' : 'never'; if (chance >= 0.95) return `${chance >= 1 ? '' : 'nearly '}${all ? 'all' : 'always'}`;
  const n = 1 / chance; if (n > 20) return `1 in ${num(n > 100 ? Number(n.toPrecision(2)) : Math.round(n / 5) * 5)}`; // nobody says "1 in 43"
  const one = Math.max(2, Math.floor(n)); const [top, out] = [[1, one + 1], [1, one], ...ODDS].sort((x, y) => x[0] / x[1] - y[0] / y[1]).reduce((best, x) => (Math.abs(x[0] / x[1] - chance) < Math.abs(best[0] / best[1] - chance) - 1e-9 ? x : best));
  return `${top} in ${out}`;
}
/** 1.2 GB, 29 MB, 548 KB. */
export const bytes = (count) => (!num(count) ? '' : count >= 1e9 ? `${num(Math.round(count / 1e8) / 10)} GB` : count >= 1e6 ? `${num(Math.round(count / 1e6))} MB` : `${num(Math.max(1, Math.round(count / 1e3)))} KB`);

// --- Words ---
/** "ice, granite and basalt". most: only so many, then "and 2 more"; word: 'or' between two ways. */
export function and(names, { most = Infinity, word = 'and' } = {}) {
  const all = [names].flat().filter(Boolean);
  if (all.length > most) return `${all.slice(0, most).join(', ')} and ${num(all.length - most)} more`;
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} ${word} ${all.at(-1)}` : all[0] ?? '';
}
const SPELLED = /^(RSI|MPUV|MVSA|SCU|UEE|UEC)$/; // said letter by letter, although one could read it as a word
/** "a Cutlass Black", "an Aurora", "an LH86 Pistol", "a ROC", "a MISC Fortune", "an 890 Jump", "an hour": by the sound. */
export function a(name) {
  const word = String(name ?? '').trim(); if (!word) return '';
  const first = word.split(/[\s-]/)[0].replace(/^["'\u201c\u2018]/, ''); // "ROC" and "GEMINI" are read as words: a vowel stands behind their first letter
  const letters = /^[A-Z][A-Z0-9]*$/.test(first) && (first.length < 3 || /\d/.test(first) || SPELLED.test(first) || !/[AEIOU]/.test(first.slice(1)));
  const vowel = letters ? /^[AEFHILMNORSX]/.test(first) : /^([aeiou]|hour|hono|hones|heir|8|1[18](?!\d))/i.test(first) && !/^(uni|use|usu|uti|ura|ufo|one$|once$|eu)/i.test(first);
  return `${vowel ? 'an' : 'a'} ${word}`;
}
/** The first letter large. */
export const start = (text) => String(text ?? '').replace(/^./, (first) => first.toUpperCase());
const COUNTED = /(rifle|pistol|shotgun|crossbow|scattergun|repeater|cannon|gatling|railgun|laser|launcher|gun|knife|scope|magazine|grenade|helmet|backpack|undersuit|core|suit|module|cooler|shield|drive|radar|turret|torpedo|missile|rack|pod|blade|beam|jet|[LSH]MG|tool|device|battery|canister|medpen|pen|bottle|crate|box|gem|crystal|stone|ship|part|piece|coin|token|fabricator|elevator|favor|horn|pearl)$/i; const GRADE = / \((?:Grade|Tier) [^()]+\)$/i;
/** The name of a thing as one says it of several: "P4-AR Rifles", "Chimalli shields". A name that ends in a color, an edition or a number stays as it is: "CR-60", "Morozov-SH Helmet Thule"; a grade stays behind it, "Valakkar Pearls (Grade AA)". */
export const several = (name) => { const all = String(name ?? '').trim(); const grade = GRADE.exec(all)?.[0] ?? ''; const word = all.slice(0, all.length - grade.length); return `${!COUNTED.test(word) ? word : /knife$/i.test(word) ? word.replace(/fe$/, 'ves') : /(x|s|ch|sh)$/i.test(word) ? `${word}es` : /[^aeiou]y$/i.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`}${grade}`; };
/**
 * How much of what. 'line' "12 SCU of Agricium", 'row' "12 SCU Agricium"; pieces in both "2 P4-AR Rifles", "3 CR-60". Takes { amount, kind, name } as the lists of the player have it, or { scu, name } and { count, name } as a recipe has it. Without a name only "12 SCU".
 */
export function amount(of, how = 'line') {
  const { amount: many = null, scu = null, count = null, kind = null, name = '' } = of ?? {}; const n = scu ?? count ?? many; if (!num(n)) return String(name ?? '');
  const cargo = scu != null || (count == null && /^(commodity|cargo)$/.test(kind ?? '')); if (!name) return cargo ? `${num(n)} SCU` : num(n);
  return cargo ? `${num(n)} SCU ${how === 'row' ? '' : 'of '}${name}` : `${num(n)} ${Number(n) === 1 ? name : several(name)}`;
}
const FRONT = /^(?:Notice board job|(?:XS|Small|Med\.|Lrg\.|Mjr\.|XL|Special) Purchase Order|(?:Green|Blue|Yellow|Orange|Red) (?:Level|Lvl\.) Contract): (?=\S)/;
/** A long title for a bar or a small card: "Download data" for "Notice board job: download data". It stays whole where one of the others beside it would read the same. The full title belongs on the page of the job, into its hint and to the ear. */
export const shortTitle = (title, others = []) => { const cut = (t) => start(String(t ?? '').replace(FRONT, '')); const own = cut(title); return (others ?? []).some((o) => o !== title && cut(o) === own) ? String(title) : own; };

// --- How old a report is. One rule for all pages ---
/** A price younger than this has a full dot, an older one a ring. */
export const FRESH = 2 * DAY;
/** From here on it is called old, in amber. */
export const LATE = 14 * DAY;
/** A time that can be one: what comes from the net may be no date at all. */
const dated = (at) => at != null && Number.isFinite(+new Date(at));
export const fresh = (at) => at != null && now() - at < FRESH;
export const late = (at) => at != null && now() - at > LATE;
/** The oldest report among offers, or among times: what a sum, a pair of prices or a column has to say. */
export const oldest = (list) => [list].flat(2).reduce((min, x) => { const at = typeof x === 'number' ? x : x?.updatedAt; return dated(at) && (min == null || at < min) ? at : min; }, null);
/** Did the player see this price at a kiosk themselves? Its time ends in half a thousandth, src/data/sights.js. */
export const eyed = (at) => at != null && at % 1 !== 0;
/** "reported 4 days ago", or "you saw it 5 min ago". */
export const reported = (at) => `${eyed(at) ? 'you saw it' : 'reported'} ${howOld(at, 'ago')}`;
/**
 * How old, never rounded up: 'line' "21 hours old", "1 day old"; 'row' "21 h", "3 days"; 'ago' "10 h ago", "2 days ago"; 'said' is 'line', and "you saw it 5 min ago" for a price of their own. Over 14 days a row says "24 days old" too, from 60 days on in months.
 */
export function howOld(at, how = 'line', to = now()) {
  if (!dated(at)) return 'no date';
  if (eyed(at) && how === 'said') return `you saw it ${howOld(at, 'ago', to)}`; if (eyed(at) && how === 'row') return `seen ${howOld(at, 'ago', to)}`;
  const t = to - at;
  if (t < -DAY) return 'date not known'; // the clock of this PC was wrong then, or is now
  const m = Math.floor(Math.max(0, t) / MIN); const hours = Math.floor(m / 60); const d = Math.floor(hours / 24);
  if (how === 'ago') { if (m < 2) return 'just now'; if (!hours) return `${m} min ago`; if (!d) return `${hours} h ago`; }
  const stretch = !hours ? (how === 'row' ? `${Math.max(1, m)} min` : m < 2 ? 'just now' : `${m} min`) : !d ? (how === 'row' ? `${hours} h` : plural(hours, 'hour')) : d < 60 ? plural(d, 'day') : d < 730 ? plural(Math.max(2, Math.floor(d / 30.4)), 'month') : plural(Math.floor(d / 365), 'year');
  if (how === 'ago') return `${stretch} ago`;
  return (how === 'row' && t <= LATE) || stretch === 'just now' ? stretch : `${stretch} old`;
}

/** One age for several prices, out of their times or offers: "prices 5 days old" when all are the same, else "prices up to 11 days old". Nothing without a time. */
export function ages(list) { const all = [list].flat(2).map((x) => (typeof x === 'number' ? x : x?.updatedAt)).filter(dated); if (!all.length) return ''; const old = howOld(oldest(all)); if (all.every(eyed)) return `you saw ${all.length > 1 ? 'these prices' : 'this price'} ${howOld(oldest(all), 'ago')}`; return old === 'just now' ? 'prices just reported' : `prices ${new Set(all.map((x) => howOld(x))).size > 1 ? 'up to ' : ''}${old}`; }

// --- Times ---
/** A stretch of time: "9 min", "2 h 14 min", "under 1 min", and from 48 hours on "3 days 1 h". */
export function span(ms) {
  if (num(ms) === '') return ''; if (ms < MIN / 2) return 'under 1 min';
  const m = Math.max(1, Math.round(ms / MIN));
  if (m >= 48 * 60) { const hours = Math.round(m / 60); return `${num(Math.floor(hours / 24))} days${hours % 24 ? ` ${hours % 24} h` : ''}`; }
  return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}
/** What is left on a clock: with seconds under ten minutes, "8 min 20 s", without them on the minute, "5 min". */
export const left = (ms) => { const sec = Math.max(0, Math.ceil(ms / 1000)); return num(ms) === '' ? '' : sec >= 600 ? span(ms) : sec >= 60 ? `${Math.floor(sec / 60)} min${sec % 60 ? ` ${sec % 60} s` : ''}` : `${sec} s`; };
/** The length of a job: "65 min", "100 min", and from two hours on "3 h", "2 h 30 min". */
export const minutes = (count) => (num(count) === '' ? '' : count < 0.5 ? 'under 1 min' : Math.round(count) < 120 ? `${num(Math.round(count))} min` : span(count * MIN));
/** "12:11 AM". */
export const clock = (at) => (dated(at) ? new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ') : '');
/** "23 December", with the year when it is another one than now; day(at, true) always with it, day(at, false) never. A bare "2026-12-23" is that day everywhere, not the evening before in America. */
export const day = (at, year = new Date(at).getUTCFullYear() !== new Date(now()).getUTCFullYear()) => { if (!dated(at)) return ''; const zone = typeof at === 'string' && at.length === 10 ? { timeZone: 'UTC' } : {}; const part = (o) => new Date(at).toLocaleDateString('en-US', { ...o, ...zone }); return `${part({ day: 'numeric' })} ${part({ month: 'long' })}${year ? ` ${part({ year: 'numeric' })}` : ''}`; };
/** "12:11 AM" today, "6:20 PM yesterday", "9:05 AM on Thursday", "9:05 AM on 31 December". */
export function when(at) {
  if (!dated(at)) return '';
  const off = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now()).setHours(0, 0, 0, 0)) / DAY);
  return `${clock(at)}${off === 0 ? '' : off === -1 ? ' yesterday' : off === 1 ? ' tomorrow' : Math.abs(off) < 6 ? ` on ${new Date(at).toLocaleDateString('en-US', { weekday: 'long' })}` : ` on ${day(at, false)}`}`;
}
/** Since when something is counted: "since 9:40 PM" within half a day, "since 6:20 PM yesterday", then "since 23 December". */
export const since = (at) => (!dated(at) ? '' : `since ${now() - at < 12 * HOUR ? clock(at) : /yesterday/.test(when(at)) ? when(at) : day(at)}`);

// --- Places and ways. All of them take an offer, a place or a job as the service gives it: { place, short, system, here, minutes, jumps } ---
/** "ARC-L4" for "ARC-L4 Faint Glen Station, ArcCorp": what every pilot calls it. A gate keeps the system it stands in, "Pyro Gateway (Stanton)". */
export function short(o) {
  if (o == null) return '';
  if (typeof o !== 'string' && o.short) return o.short;
  return String(typeof o === 'string' ? o : o.place ?? o.name ?? '').split(',')[0].replace(/^([A-Z]{3}-L\d) .*/, '$1').replace(/^Shubin Mining Facility /, '').replace(/ Salvage Center$/, '').trim();
}
const jumps = (n) => (n === 1 ? 'one jump' : `${few(n)} jumps`);
/** Flight in whole minutes: "3 min", "under 1 min". Takes minutes or the whole offer. */
export const flight = (o) => { const m = typeof o === 'number' ? o : o?.minutes; return num(m) === '' ? '' : m < 0.5 ? 'under 1 min' : `${num(Math.max(1, Math.round(m)))} min`; };
/** How far: 'line' "3 min away", "9 min and one jump away", "here"; 'row' "9 min, one jump". Nothing if nobody knows. */
export function way(o, how = 'line') {
  if (!o) return '';
  if (o.here) return 'here';
  const parts = [flight(o), o.jumps ? jumps(o.jumps) : ''].filter(Boolean);
  if (!parts.length) return '';
  return how === 'row' ? parts.join(', ') : `${parts.join(' and ')} away`;
}
/** "ARC-L4, 3 min away", "Levski in Nyx" (way not known, other system than `home`), "here in Area 18". */
export function where(o, { home = null, how = 'line' } = {}) {
  if (!o) return '';
  if (o.here) return `here in ${short(o)}`;
  const far = way(o, how);
  return `${short(o)}${!far && home && o.system && o.system !== home ? ` in ${o.system}` : ''}${far ? `, ${far}` : ''}`;
}
/** The same for what one buys or rents, with the shop before it: "CenterMass, Area 18, 3 min away", "CenterMass, here". */
export const buyWay = (o, how = 'line') => [counter(o), o?.here ? 'here' : where(o, { how })].filter(Boolean).join(', ');
/** "Show the way to ARC-L4"; under a gate's name, which is long and stands right above, only "Show the way"; where the player stands already `there` ("Show the shop"). */
export const wayTo = (o, there = 'Show the way there') => (o?.here ? there : /Gateway/.test(short(o)) || !short(o) ? 'Show the way' : `Show the way to ${short(o)}`);
/** Several places in few letters: "CRU-L1, L2 and HUR-L3". More than four: two of them "and 3 more". */
export function placeGroup(places, { most = 4 } = {}) {
  const all = [places].flat().map(short).filter(Boolean); const some = all.length > most ? all.slice(0, 2) : all; let was = null;
  const words = some.map((name) => { const [, group = null, point] = /^([A-Z]{3})[ -](L\d)$/.exec(name) ?? []; const same = group && group === was; was = group; return same ? point : name; });
  return all.length > some.length ? `${words.join(', ')} and ${num(all.length - some.length)} more` : and(words);
}
/** From where the ways are counted, out of view.me, for a note with the button "Somewhere else?": "Counted from Area 18, where you were 10 h ago.", typed by hand "Counted from Area 18." Nothing while the game says it, and nothing when nobody knows. */
export const countedFrom = (me) => (me?.live || !short(me?.place) ? '' : `Counted from ${short(me.place)}${me.place.at == null ? '' : `, where you were ${howOld(me.place.at, 'ago')}`}.`);
/** For the note under an answer that would be another one without Guide me, with the button "Look everywhere": "Only Stanton, because Guide me is on". more: "80% of your money". */
export const onlyIn = (system, more = '') => (system || more ? `Only ${and([system, more])}, because Guide me is on` : '');

// --- What a shop takes, has and usually pays. o: an offer of the service, load and hold in SCU ---
/** What a buyer still takes: "room for 434 SCU", "room for 434 of 600 SCU" when it is less than the load, "has room", "nearly full", "full, buys nothing now", "room not reported". */
export const room = (o, load = 0) => (o?.stockCode === 7 ? UNKNOWN.full : num(o?.demand) && o.demand > 0 ? `room for ${num(o.demand)}${load > o.demand ? ` of ${num(load)}` : ''} SCU` : o?.stockCode === 6 ? 'nearly full' : o?.stockCode ? 'has room' : UNKNOWN.room);
/** What a seller has: "35 SCU in stock", "only 35 SCU" when it is less than the hold, "has some", "plenty in stock", "sold out", "stock not reported". */
export const stock = (o, hold = 0) => (o?.stockCode === 1 ? UNKNOWN.soldOut : num(o?.stock) && o.stock > 0 ? (hold > o.stock ? `only ${num(o.stock)} SCU` : `${num(o.stock)} SCU in stock`) : o?.stockCode ? (o.stockCode > 5 ? 'plenty in stock' : 'has some') : UNKNOWN.stock);
/** "High for ARC-L4, usually ~10,600", "Low for MIC-L4, usually ~6,800", nothing when it is as always (less than 3% off). */
export function usually(o) { const off = o?.usual && o.price ? o.price / o.usual - 1 : 0; return Math.abs(off) < 0.03 ? '' : `${off > 0 ? 'High' : 'Low'} for ${short(o)}, usually ${rough(o.usual, o.usual >= 100000 ? 1000 : o.usual >= 1000 ? 100 : 1)}`; }
/** The counter without the place that stands beside it: "Dumper's Depot" for "Dumper's Depot - Area 18". An offer that brings `counter` and `inside` of the service has it told already. */
export function shop(o) {
  if (o?.counter !== undefined) return [o.counter, o.inside].filter(Boolean).join(', ');
  const flat = (text) => text.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, ''); const place = flat(o?.place ?? ''); const all = String(o?.shop ?? '').split(/\s*-\s+/).map((x) => x.trim()).filter(Boolean);
  return all.filter((x) => !place.includes(flat(x)) && !(x === 'Trade and Development Division' && all.includes('TDD'))).map((x) => (x === 'Admin' ? 'Admin office' : x)).join(', ');
}
/** The name over the door, without the floor and the city: "CenterMass" for "CenterMass - IO North Tower - Area 18". */
export const counter = (o) => (o?.counter !== undefined ? o.counter ?? '' : shop(o).split(', ')[0]);
/** The same within a sentence. Some shops are called by what they sell: "6 at the shop "Armor"", else nobody takes it for a name. */
const PLAIN = /^(Admin|Armor|Guns|Hot Dogs|Noodles|Personal Weapons|Pizza|Rust|Ship Parts|Ship Weapons|Sundries|Tools & Supplies|Weapons and Armor)$|^(Admin office|Bar|Burrito Bar|Cargo Services|Clothing Shop|FPS Shop|Juice Bar|Medical Shop|Noodle Bar|Pharmacy|Refinery Shop|Shop|Shop Terminal)$/;
export const door = (o) => { const name = counter(o); const [, is, does] = PLAIN.exec(name) ?? []; return is ? `the shop "${name}"` : does ? `the ${name}` : name; };
/** Where one buys or rents, always with the shop, also from far away: "CenterMass, Area 18", in a sentence "the shop "Armor", Bloom"; where one stands "CenterMass, here". Only the place where the shop is not known. */
export const buyAt = (o, name = door(o)) => [name, o?.here ? 'here' : short(o)].filter(Boolean).join(', ');

// --- Keys of the game. No text of the service marks them; in brackets, [F1], withKeys() and steps() draw them as caps ---
const HOLD = /^(?:(?:press|hold) and (?:hold|release)|double[- ](?:tap|press)|hold|tap|press)(?: down)?\s+/i;
const BETWEEN = /(?<=\S)(?<!\bNumpad\s*)\s*\+\s*|\s+\/\s+|(?<=\S)\s*,\s*(?:then\s+)?|(?<=\d)\s+to\s+(?=\d)|\s+(?:then|or|and)\s+/i; // a plus or a comma at the start is the key itself: "Hold + on the number pad", "Ctrl + ,"
const ROW = /^(?:[A-Z0-9] )+[A-Z0-9]$/; // "W A S D"
const together = (names) => names.flatMap((key, i) => (i ? [{ word: '+' }, { key }] : [{ key }])); const digit = (way) => Number(/^(?:Numpad )?(\d)$/.exec(way.at(-1))?.[1]);
/** Three or more ways that only differ in a number that goes up by one: "Numpad 1 to Numpad 9". */
const counted = (ways) => ways.length > 2 && ways.every((w, i) => (i ? digit(w) === digit(ways[i - 1]) + 1 && String(w.slice(0, -1)) === String(ways[0].slice(0, -1)) : digit(w) >= 0));
function rowParts({ keys, also, how }) {
  const ways = [keys, ...(also ?? [])].filter(Boolean); const all = ways.map((w) => (typeof w === 'string' ? keyParts(w) : together(w))); const names = all.map((w) => w.flatMap((p) => p.key ?? [])); const [first, then] = String(how ?? '').split(/,\s*/);
  const drawn = counted(names) ? [...all[0], { word: 'to' }, all.at(-1).at(-1)] : names.length > 2 && names.every((w) => w.length === 1) ? all.flat() : all.flatMap((w, i) => (i ? [{ word: 'or' }, ...w] : w));
  return [first && { word: first }, ...drawn, then && { word: then }].filter(Boolean);
}
/**
 * What a combination is made of, as the service writes it: "Hold Left Alt + N" is [{ word: 'Hold' }, { key: 'Left Alt' }, { word: '+' }, { key: 'N' }]; between "A / D" stands "or", and "W A S D" or "W, A, S, D" are four keys.
 * Takes the names of keys that are pressed together too, ['Left Alt', '1'], and a row of the call keys(), { keys, also, how }: "hold Left Alt + 1 to 3".
 */
export function keyParts(combo) {
  if (Array.isArray(combo)) return together(combo.filter((k) => /^(string|number)$/.test(typeof k) && String(k).trim()).map(String)); if (combo && typeof combo === 'object') return rowParts(combo);
  const text = String(combo ?? ''); const [how = ''] = HOLD.exec(text) ?? []; const rest = text.slice(how.length); const { 0: between = '', index: end = rest.length } = BETWEEN.exec(rest) ?? {};
  const [, name, where = null] = /^(.*?)(?:\s+((?:on|while) .+))?$/.exec(rest.slice(0, end).trim()); const glue = between.trim(); // "+ on the number pad", "Left Shift while aiming"
  return [how && { word: how.trim() }, ...(ROW.test(name) ? name.split(' ') : [name].filter(Boolean)).map((key) => (/^release$/i.test(key) ? { word: key } : { key })), where && { word: where },
    between && glue !== ',' && { word: glue === '/' ? 'or' : glue[0] === ',' ? 'then' : glue }, ...(between ? keyParts(rest.slice(end + between.length)) : [])].filter(Boolean);
}
const NAMED = '(?:Left|Right) (?:Alt|Ctrl|Shift)|Page (?:Up|Down)|(?:left|right|middle) mouse|mouse wheel|Backspace|Escape|Esc|Enter|Space|Tab|Home|End|F1[0-2]|F[1-9]';
const LETTER = `(?:${NAMED}|[A-Z](?![\\w'\u2019-])|[[\\]+](?=[\\s.,]|$))`; const ANY = `(?:${LETTER}|[0-9](?=[.,;:]|$| (?:to|for|and|or|then|again|until|while|key)\\b))`; // "hold 8 SCU" names no key
const AND = '(?:, then |, and |, or |, | \\+ | and | or )'; const run = (key) => `${key}(?:${AND}${key})*`;
const FOUND = [ // a letter is a key only behind what one does with it, so that "A friend" and "Press I" can be told apart
  new RegExp(`(?<=\\b(?:[Pp]ress|[Pp]ressing|[Hh]old|[Hh]olding|[Tt]ap|[Rr]elease|[Kk]eys?|then)\\s+)${run(ANY)}`, 'g'), new RegExp(`(?<=\\b(?:with|[Uu]se)\\s+)${run(LETTER)}`, 'g'), new RegExp(`(?<=\\b[Tt]he\\s+)(?:${ANY}|plus|comma)(?=\\s+keys?\\b)`, 'g'),
  new RegExp(`(?:Left|Right) (?:Alt|Ctrl|Shift)(?: \\+ ${ANY})?`, 'g'), /\bF(?:1[0-2]|[1-9])\b|\bBackspace\b|\b(?:left|right|middle) mouse\b|\bmouse wheel\b/g,
];
const caps = (combo) => combo.split(new RegExp(`(${AND}| / )`)).map((k, i) => (i % 2 ? k : ROW.test(k) ? k.replace(/\S/g, '[$&]') : `[${k}]`)).join('');
const outside = (text, f) => text.split(/(\[(?:[^\][]+|[[\]])\])/).map((t, i) => (i % 2 ? t : f(t))).join('');
const KEYS = /^(?:.|F(?:[1-9]|1\d|2[0-4])|(?:(?:Left|Right) )?(?:Alt|Ctrl|Control|Shift|Win(?:dows)?)|(?:Numpad|Num) ?\S+|Num(?:ber)? ?Lock|Caps ?Lock|Scroll ?Lock|Page ?(?:Up|Down)|(?:Arrow )?(?:Up|Down|Left|Right)(?: Arrow)?|Arrow keys|(?:(?:Left|Right|Middle) )?Mouse(?: (?:Button|Wheel|\d))?(?: \d)?|Mouse ?\d|Wheel|Print ?Screen|Backspace|Escape|Esc|Enter|Return|Space(?: ?bar)?|Tab|Home|End|Insert|Ins|Delete|Del|Pause|Menu|Plus|Minus|Comma|Period|Dot|Slash|Backslash)$/i;
/** Is this what stands on a key or a mouse button? A guide of the wiki writes "[options]" too, and that is none. names: what the service calls a key beside its sentence. */
export const isKey = (name, names = []) => { const each = keyParts(name).flatMap((p) => p.key ?? []); return each.length > 0 && (each.every((k) => KEYS.test(k)) || (names ?? []).some((k) => [bare(k), ...single(k)].includes(String(name)))); };
/** What a cap says: the mouse is written like the other keys, "Left Mouse", "Mouse Wheel", wherever the words come from. */
export const keyName = (name) => (/^(?:(?:left|right|middle) )?mouse(?: (?:button|wheel))?$/i.test(name) ? name.replace(/\b[a-z]/g, (x) => x.toUpperCase()) : name);
const bare = (k) => String(k?.keys ?? k ?? '').replace(HOLD, ''); const single = (combo) => keyParts(combo).flatMap((p) => p.key ?? []);
const BEFORE = /(?:^|[\s(])(?:press|hold|tap|release|with|use|or|and|then|keys?)\s(?:\[[A-Z0-9]\], )*$/i; // before a letter that is a key, and not the word "I" or "A"; in "W, A, S and D" it stands before the first
function marked(text, names) {
  const known = [...new Set(names.map(bare).flatMap((n) => [n, ...single(n)]))].filter((n) => n && n !== 'Mouse').sort((x, y) => y.length - x.length); if (!known.length) return text;
  const find = new RegExp(`(?<![\\w-])(?:${known.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w-])`, 'gi'); let out = ''; let from = 0;
  for (const { 0: key, index } of text.matchAll(find)) { out += text.slice(from, index); from = index + key.length; const alone = /(?:^|, )$/.test(out) && /^(?:,|$)/.test(text.slice(from)); out += (known.includes(key) ? key.length === 1 && !alone && !BEFORE.test(out) : /^\w+$/.test(key)) ? key : caps(key); } // "in space" is not the key Space
  return out + text.slice(from);
}
/**
 * "Press Left Alt + N or Y to rise" as "Press [Left Alt] + [N] or [Y] to rise". names: the keys the service gives beside its sentence, [{ keys: 'Left Alt + N' }] or texts; they are found wherever they stand (one of a single letter or digit too where it stands alone between commas, "5, Left Alt, F"), all others behind press, hold, tap, release, with, use, then. Brackets that are there already stay.
 */
export function capped(text, { names = [] } = {}) {
  let t = String(text ?? ''); for (const found of FOUND) t = outside(t, (x) => x.replace(found, caps)); t = outside(t, (x) => marked(x, names ?? [])); if (!/\[.+\]/.test(t)) return t;
  return outside(t.replace(/(\[\d\] to )(\d)(?![\w\]])/g, '$1[$2]'), (x) => x.replace(/((?:^| )(?:and|or) )([A-Z0-9])(?= (?:to|for) )/g, '$1[$2]')).replace(/(^|[\s(])([B-HJ-Z])(?=(?:,| and| or|, and|, or) \[)/g, '$1[$2]'); // "press Space to jump and C to crouch", "what F, F1 and F2 do"
}
/** The keys of a step that none of its sentences names, for the line "Good to know". Of two keys for one thing, "A / D", a sentence may name each on its own; keys that are pressed together have to stand together. */
export const otherKeys = (texts, keys) => [keys ?? []].flat().filter((k) => {
  const combo = bare(k); if (!combo) return false; const each = combo.includes('+') ? [caps(combo)] : single(combo).map((x) => `[${x}]`);
  return ![texts ?? []].flat().some((t) => { const said = capped(t, { names: [k] }).toLowerCase(); return each.every((x) => said.includes(x.toLowerCase()) || (x === '[+]' && said.includes('[plus]')) || (x === '[Mouse]' && said.includes('mouse'))); });
});

// --- What the player types ---
/** 12500 out of "12,500", 65000 out of "65k", 1200000 out of "1.2m". null when it is no amount, or more than anyone can have: then WRONG.money says so. */
export function readMoney(text) {
  const m = String(text ?? '').trim().toLowerCase().replace(/auec$/, '').trim().match(/^(\d[\d,. ]*?)\s*(k|m|mil|million|thousand)?$/);
  if (!m) return null;
  let digits = m[1].replace(/\s/g, '');
  digits = m[2] ? digits.replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.') : /^\d{1,3}([,.]\d{3})+$/.test(digits) ? digits.replace(/[,.]/g, '') : digits.replace(/,/g, '');
  const n = Number(digits) * (/^m/.test(m[2] ?? '') ? 1e6 : m[2] ? 1e3 : 1);
  return n < 1e11 ? Math.round(n) : null; // nobody has a hundred billion: a finger lay on a key too long
}
/** 12.5 out of "12.5" or "12,5" or "1,250". "1,2505" is 1,250 with a 5 typed behind it. null when it is no number, or more than anyone can have. */
export function readNumber(text) {
  const t = String(text ?? '').trim().replace(/\u2212/g, '-'); if (!/^-?[\d.,\s]+$/.test(t)) return null;
  const n = Number(/^-?(\d{1,3}(,\d{3})+|[1-9]\d{0,2}(,\d{3})*,\d{4,})(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(/\s/g, '').replace(',', '.'));
  return Math.abs(n) < 1e15 ? n : null; // as in readMoney()
}
export const WRONG = { money: 'That is no amount. Type it like 12,500 or 65k.', number: 'That is no number.' };

// --- The same words everywhere ---
/** What stands in place of something nobody knows. Never an empty place, never a zero. */
export const UNKNOWN = {
  sell: 'No sell reports', sold: 'Not sold', price: 'In shops, price not known', pay: 'Pay not listed', time: 'time not known', pads: 'Pads not reported', room: 'room not reported', stock: 'stock not reported', way: 'way not known', yet: 'not known yet',
  soldOut: 'sold out', full: 'full, buys nothing now', none: 'none', coming: 'on its way', looking: 'looking it up', often: 'not known how often', safe: 'No safe zone reported', watched: 'No security reported',
};
/** The four questions, asked in one form on every page, with their button and the name view.ask() takes. In the order they are asked. */
export const ASK = {
  ship: { words: 'Which ship do you fly?', button: 'Pick your ship' },
  money: { words: 'How much money do you have?', button: 'Tell me' },
  place: { words: 'Where are you?', button: 'Pick a place' },
  crime: { words: 'Are you wanted?', button: 'Tell me' },
};
/** The one press that opens a job, the same words and sign on every page: main({ ...OPEN_JOB, go }). */
export const OPEN_JOB = { words: 'Open the job', sign: 'crate' };
const SPOKEN = { Control: 'Ctrl', CommandOrControl: 'Ctrl', Super: 'Windows', PageUp: 'Page Up', PageDown: 'Page Down', PrintScreen: 'Print Screen', numadd: 'Numpad +', numsub: 'Numpad -', nummult: 'Numpad *', numdiv: 'Numpad /', numdec: 'Numpad .' };
/** The helper's own keys, which the settings keep as Electron writes them, as one reads them: ownKeys('Control+Alt+numadd') is ['Ctrl', 'Alt', 'Numpad +'], for keys(); with { caps: true } it is '[Ctrl] + [Alt] + [Numpad +]', for withKeys(). */
export const ownKeys = (combo, { caps: marked = false } = {}) => { const all = String(combo ?? '').split(/\+(?=.)/).map((k) => k.trim()).filter(Boolean).map((k) => SPOKEN[k] ?? k.replace(/^num(\d)$/, 'Numpad $1')); return marked ? all.map((k) => `[${k}]`).join(' + ') : all; };
