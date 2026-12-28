// How do I get there, and is it worth it? The flight as the large line, what the own load brings there, then the same cards as on Here.
import { a, age, and, answer, button, card, flight, h, howOld, link, main, num, short, start, trip, way } from '../parts/index.mjs';
import { about, buying, desks, guided, inFull, leftThere, noted, noWay, ONLY_MAP, read, rest, sameAs, sceneOf, sells, signs, wasAt, wholeList, youHere, yours } from './shared-places.mjs';
import { aboutPlace, marker } from './shared-danger.mjs';

export const title = (d) => (d.place ? `How do I get to ${d.place.short}?` : 'That place is gone');
export const lists = ['places', 'cargo'];

export async function load(view) {
  const { id, system } = view.params; const p = id && await view.call('place', system ? { place: id, system } : id, { guided: guided(view) }); if (!p) return { gone: true };
  const { place: at, ship } = view.me; const was = p.here ? wasAt(view) : null; if (was) p.here = false; // the game was closed long ago: the page is one of a place that is somewhere, and says when one was there
  const [d, mark, fly] = await Promise.all([read(view, p), view.call('dangerAt', { place: inFull(p), system: p.system, placeId: p.id }), at && !p.here && !was ? view.call('flight', { place: at.place, system: at.system }, { place: inFull(p), system: p.system }, ship?.id ?? null) : null]);
  const near = fly && !fly.seconds ? sameAs(await view.call('nearestWith', null, { limit: 1 }))({ near: true, moon: p.moon }) : null; // the flight has no time on the own planet
  return { ...d, mark, was, near, full: inFull(p), from: at ? { name: short(at.place), ball: at.place.split(', ')[1] ?? at.place } : null, fly: fly && { seconds: fly.seconds, jumps: fly.jumps, distance: fly.distance, legs: fly.legs, missing: fly.missing, own: fly.own } };
}

/** The minutes of the flights so that they add up to the whole: the longest one takes the rounding. */
function shares(legs, seconds) {
  const all = legs.map((l) => Math.round(l.seconds / 60)); const long = legs.reduce((most, l, i) => (l.seconds > legs[most].seconds ? i : most), 0);
  return all.map((m, i) => (i === long ? m + Math.round(seconds / 60) - all.reduce((n, x) => n + x, 0) : m));
}
/** Where one is, the flight, a gate if there is one, the place, and what the time leaves out. */
function route(view, d) {
  const { fly, place: p } = d; const mins = fly.jumps ? shares(fly.legs, fly.seconds) : [fly.seconds / 60]; const gate = (l) => (/\(/.test(l.to) ? l.to : `${l.to} (${l.system})`);
  const stops = [{ name: d.from.name, line: youHere(view), here: true, ball: d.from.ball }, ...fly.legs.slice(0, -1).map((l, i) => ({ name: gate(l), line: `jump to ${fly.legs[i + 1].system}`, sign: 'gate' })), { name: p.name, sign: /station/i.test(p.kind) ? 'dock' : 'pin', ball: /^City$/.test(p.kind) ? p.around : null }];
  const legs = mins.map((m) => ({ words: [fly.seconds && flight(m), !fly.jumps && fly.distance >= 0.1 && `${num(Math.round(fly.distance * 10) / 10)} million km`].filter(Boolean).join(', ') }));
  return trip({ stops, legs, about: `From ${d.from.name} to ${p.name}` });
}
const top = (view, d) => h('p.quiet.t14', !d.fly.seconds ? "How long the flight there takes isn't known." : [`Flight only, with ${d.fly.own ? `your ${view.me.ship.name}` : 'a common quantum drive'}.`, h('br'), `${start(and(d.fly.missing))} come on top.`]); // two lines: in a wide window one would be too long to read

/** The first card: what the own load brings there, beside the way. */
function going(view, d) {
  if (!d.fly) return null; const { load, than } = d;
  if (!load) return card({ title: 'The way there', key: 'way', size: 's', parts: top(view, d), side: route(view, d) }); // how long it takes is the large line of the page already
  return card({ title: start(yours(load)), key: 'way', size: 's', number: num(load.pay), unit: 'aUEC', ...(than ? { line: [than.more ? `${num(Math.abs(than.more))} ${than.more > 0 ? 'more' : 'less'} than here` : 'as much as here', age(than.at), noted(load)] } : { age: load.at, parts: noted(load) && h('p.quiet', noted(load)) }), side: [route(view, d), top(view, d)] });
}

/** What the large line says about it, and the press under it. */
function first(view, d) {
  const { place: p, fly } = d; const it = a([d.kind, d.lies].filter(Boolean).join(' ')); const map = { sign: 'map', words: 'Look at the map', go: ['places', { tab: 'map', marks: [p.name], title: p.name, system: p.system }] };
  if (d.here) return { say: { words: p.short, rest: 'is where you are' }, press: { sign: 'pin', words: 'What you can do here', go: ['places', {}] } };
  if (d.was) return { say: { words: p.short, rest: `is where you were ${howOld(d.was, 'ago')}` }, press: { sign: 'pin', words: 'What you can do there', go: ['places', {}] } };
  if (!d.from) return { full: true, say: { words: p.name, rest: p.kind === ONLY_MAP ? `is only on the star map of ${p.system}` : `is ${it} in ${p.system}`, lines: ['Tell the helper where you are, and it works out the way.'] }, press: { sign: 'pin', words: 'Pick a place', go: (e) => view.ask('place', e?.currentTarget) } };
  if (!fly) return { full: true, say: { words: p.name, rest: p.times > 1 ? `stands ${num(p.times)} times on the star map of ${p.system}` : p.kind === ONLY_MAP ? `is only on the star map of ${p.system}` : `is ${it} in ${p.system}`, lines: [noWay(view, "The way there isn't known.")] }, press: map };
  const far = way({ minutes: fly.seconds / 60, jumps: fly.jumps });
  return { say: { words: p.short, rest: fly.seconds ? `is ${/^under/.test(far) ? '' : 'about '}${far}` : `is on the same ${d.near} as you`, lines: [p.tight && `The pads there are reported too small for your ${view.me.ship?.name ?? 'ship'}.`] }, press: { sign: 'route', words: 'Show the way', go: ['way', { place: d.full, system: p.system }] } };
}

const gone = (view) => ({ scene: 'space', head: [() => answer({ words: 'That place is no longer in the data', lines: ['The game or its players gave it another name. Look for it on the map or in the list.'] })], left: [() => main({ sign: 'map', words: 'Look at the map', go: ['places', { tab: 'map' }] }), () => link({ words: 'All places', sign: 'list', go: ['places', { tab: 'list' }] })] });

export function draw(view, d) {
  if (d.gone) return gone(view); const thing = { id: `place ${d.place.id}`, kind: 'place', name: d.place.name };
  if (d.whole) return { thing, ...wholeList(view, d) };
  const it = first(view, d); const { sell, buy } = view.params; const way = () => going(view, d); const has = () => signs(view, d, null, { flat: view.form === 'wide' }); const sale = () => sells(view, d, { said: !!d.fly }); const worth = () => buying(view, d); const kiosk = () => desks(view, d);
  return {
    scene: sceneOf(d.place), low: true, thing,
    head: [() => answer(it.say)],
    left: [() => main(it.press), () => d.load && !d.here && button({ sign: 'coin', words: 'Sell my load', go: ['sell', { tab: 'have', stop: d.place.id }] }), () => about(view, d, { named: !d.fly && !d.was, told: !!it.full }), () => d.fly && !d.fly.own && !view.me.ship && link({ words: 'Pick your ship', sign: 'ship', go: (e) => view.ask('ship', e?.currentTarget) }), () => d.left.length > 0 && leftThere(view, d), () => d.mark && aboutPlace(view, d.mark), () => rest(view, d, () => !d.mark && marker(view, [{ place: d.full, system: d.place.system, placeId: d.place.id }], 'Attacked there? Mark it'))],
    cards: sell ? [sale, way, kiosk, has, worth] : buy ? [worth, way, kiosk, has, sale] : [way, kiosk, has, sale, worth], // from a price the page starts at that part
  };
}
