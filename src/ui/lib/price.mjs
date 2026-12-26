import { h } from './dom.mjs';
import { num, ago, plural } from './format.mjs';

const SYSTEMS = ['Stanton', 'Pyro', 'Nyx'];
/** A star system's own color, so places can be told apart at a glance. `named` is for where its name stands beside it: then nobody has to hear it twice. */
export const systemMark = (system, named = false) => h('i.system', { class: SYSTEMS.includes(system) ? system.toLowerCase() : '', title: system ?? 'System not listed', ...(named ? { 'aria-hidden': 'true' } : { role: 'img', 'aria-label': system ?? 'System not listed' }) });

/** A name without spaces, signs and capitals, to compare by. */
export const flat = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
const COUNTERS = { Admin: 'Admin office' };
/** Where to fly, then which counter: "ARC-L4 Faint Glen Station, ArcCorp" and "Admin office". */
export function spot(o) {
  const parts = String(o.shop ?? '').split(/\s*-\s+/).map((s) => s.trim()).filter(Boolean);
  if (!o.place) return { place: parts.join(', ') || 'Place not listed', counter: '' };
  const place = flat(o.place);
  const counter = parts.filter((s) => !place.includes(flat(s)) && !(s === 'Trade and Development Division' && parts.includes('TDD'))).map((s) => COUNTERS[s] ?? s);
  return { place: o.place, counter: counter.join(', ') };
}

export const money = (n) => (n == null ? null : [num(n), h('small', ' aUEC')]);
export const age = (o) => h('span.age', { class: o.old ? 'old' : '', title: o.updatedAt ? new Date(o.updatedAt).toLocaleDateString() : '' }, ago(o.updatedAt));

const [EMPTY, FULL] = [1, 7]; // UEX stock codes
/** What the buyer still takes, in words. */
export const room = (o) => (o.stockCode === FULL ? 'full, buys nothing now' : o.demand ? `room for ${num(o.demand)} SCU` : null);
/** What the seller has, in words. */
export const stock = (o) => (o.stockCode === EMPTY ? 'sold out' : o.stock ? `${num(o.stock)} SCU in stock` : null);

/** What a shop asks, for a table: the price, and under it how old it is. */
export const asking = (o) => [num(o.price), h('small.what', age(o), o.stockCode === EMPTY && ', sold out')];

const NEAR = 4.5; // percent of the line; any closer and two dots would cover each other
/** Where each shop sits on the line, from the lowest price at 0 to the highest at 100. Shops with nearly the same price share a dot. Offers come best first, so the first one is the one to point out. */
export function dotsFor(offers) {
  const list = offers.filter((o) => o.price > 0);
  if (!list.length) return null;
  const [best] = list;
  const low = Math.min(...list.map((o) => o.price));
  const high = Math.max(...list.map((o) => o.price));
  const dots = [];
  for (const o of [...list].sort((a, b) => a.price - b.price)) {
    const at = high === low ? 50 : ((o.price - low) / (high - low)) * 100;
    if (dots.length && at - dots.at(-1).at < NEAR) dots.at(-1).offers.push(o); else dots.push({ at, offers: [o] });
  }
  if (high > low) dots.at(-1).at = 100;
  return { low, high, best, dots: dots.map((d) => ({ ...d, old: d.offers.every((o) => o.old), best: d.offers.includes(best) })) };
}

/** What to write under the line: the lowest price, the best one by name, and a higher one only when it is too old to trust. */
export function lineWords({ low, high, best, dots }) {
  if (low === high) {
    const n = dots[0].offers.length;
    return { middle: n === 1 ? 'the only price reported' : `${n === 2 ? 'both' : `all ${num(n)}`} places pay the same`, at: 50 };
  }
  const name = `${best.old ? 'newest' : 'best'} ${num(best.price)}`;
  const higher = best.old ? num(high) : `${num(high)}, but old`;
  const { at } = dots.find((d) => d.best);
  if (at === 0) return { left: name, right: higher, best: 'left' };
  if (at === 100) return { left: num(low), right: name, best: 'right' };
  return { ...(at > 24 ? { left: num(low) } : {}), middle: name, at, ...(at < 60 ? { right: higher } : {}), best: 'middle' };
}

/** Every shop is a dot placed by what it pays: the best one yellow and named, the usual price marked, old reports hollow. Shows in one look whether a price is a good one. */
export function priceLine(offers, usual = null) {
  const line = dotsFor(offers);
  if (!line) return null;
  const { low, high, dots } = line;
  const words = lineWords(line);
  const mark = usual != null && low !== high ? dots.find((d) => d.offers.some((o) => o.price === usual)) : null;
  const word = (at) => h('span', { class: words.best === at ? 'named' : '' }, words[at] ?? '\u00a0');
  const spots = (d) => [...d.offers.slice(0, 8).map((o) => `${num(o.price)} at ${spot(o).place}`), d.offers.length > 8 && `and ${d.offers.length - 8} more`].filter(Boolean).join('\n');
  const spoken = low === high ? `${num(low)}, ${words.middle}` : `${plural(offers.length, 'price')} from ${num(low)} to ${num(high)}, ${words[words.best]}${mark ? `, usually ${num(usual)}` : ''}`;
  return h('div.priceline', { role: 'img', 'aria-label': spoken },
    mark && h('div.ends.over', h('span', '\u00a0'), h('span.usually', { style: { '--at': `${mark.at}%` } }, `usual ${num(usual)}`)),
    h('div.track',
      mark && h('i.usual', { style: { left: `${mark.at}%` } }),
      dots.map((d) => h('i.dot', { class: `${d.old ? 'old' : ''} ${d.offers.length > 3 ? 'many' : d.offers.length > 1 ? 'some' : ''} ${d.best ? 'top' : ''}`, style: { left: `${d.at}%` }, title: spots(d) }))),
    h('div.ends', word('left'), words.middle && h('span.usually', { class: words.best === 'middle' ? 'named' : '', style: { '--at': `${words.at}%` } }, words.middle), word('right')));
}
