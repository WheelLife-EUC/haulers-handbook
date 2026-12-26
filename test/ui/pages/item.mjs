// The page of one cargo as the player chose it (look/window-a/item.png), out of nothing but the parts.
import { age, answer, bars, besides, card, dot, flight, howOld, main, num, numberField, oldest, picture, plural, shops, starMap, thing, tiles, toggle, wayTo, where, who } from '../../../src/ui/parts/index.mjs';
import { item, you } from './data.mjs';

export const screen = 'sell'; export const params = { tab: 'worth', id: item.id };
export const hung = { up: null };
export const title = (d) => `What is ${d.name} worth?`;
export const typed = { words: 'Search anything' };
export const load = () => item;

export function draw(view, d) {
  const best = d.sell[0]; const here = d.sell.find((o) => o.here); const n = view.params.scu ?? d.have; const near = d.sell.filter((o) => o.x != null); const same = near.filter((o) => o.price === here.price && !o.here); const planet = { Orison: 'right', 'New Babbage': 'below', Lorville: 'right' };
  const mark = (o) => ({ ...o, id: o.place, name: o.short, go: ['places', { tab: 'place', id: o.place }] });
  return {
    scene: 'space',
    left: [
      () => answer({ at: 'column', over: who({ picture: 'crate', name: d.name, sub: d.what }), number: num(best.price), unit: 'aUEC per SCU', rest: `at ${where(best)}`, lines: [age(best, { look: 'full', more: `room for ${num(best.room)} SCU` })] }),
      () => besides({ number: num(here.price), words: `here in ${here.short}`, age: dot(here.updatedAt) }),
      () => besides({ words: `${num((best.price - here.price) * n)} more for your ${num(n)} SCU`, line: `${flight(best)} of flight, plus take-off and landing` }),
      () => main({ sign: 'route', words: wayTo(best), go: ['way', { place: best.place, sell: d.id }] }),
      () => numberField({ words: 'I have', value: n, unit: 'SCU', onvalue: (scu) => view.set({ scu }) }),
      () => toggle({ words: `${num(d.owed)} are for my job`, on: false, onturn() {} }),
      () => bars({ rows: [{ value: best.price * n, words: `at ${best.short}`, tone: 'best' }, { value: here.price * n, words: 'here' }, { value: d.usual * n, words: 'at the usual price', tone: 'third' }] }),
    ],
    third: [() => shops({ offers: d.sell, usual: d.usual, go: ([o]) => ['places', { tab: 'place', id: o.place }], all: { words: `All ${plural(d.sell.length, 'place')}`, go: ['sell', { tab: 'worth', id: d.id, places: 'sell' }] } })],
    right: [() => starMap({ about: `Map of Stanton with every place that buys ${d.name}`, planets: d.planets, trip: true, legend: { mark: 'ring', words: `also ${num(here.price)}, 1 to 4 days old` },
      marks: near.filter((o) => o.price >= here.price || planet[o.short]).map((o) => ({ ...mark(o), ...(o === best ? { best: true, number: num(o.price), words: where(o, { how: 'row' }) } : o.here ? { number: num(o.price), words: `${o.short}, you are here`, seat: 'under' } : o.price > here.price ? { second: true, number: num(o.price) } : planet[o.short] ? { number: num(o.price), seat: planet[o.short] } : {}) })) })],
    cards: [
      () => card({ title: 'Cheapest to buy', size: 'm', number: num(d.buy[0].price), unit: 'aUEC', line: [`at ${d.buy[0].short}, one jump away`, `${howOld(d.buy[0].updatedAt)}, only ${num(d.buy[0].stock)} SCU`], parts: besides({ number: num(d.buy[1].price), words: `at ${d.buy[1].short}, no jump`, age: dot(d.buy[1].updatedAt) }), link: { words: 'See all sellers', go: ['sell', { tab: 'worth', id: d.id, places: 'buy' }] },
        side: picture({ name: 'station', slim: '38% 50%', plate: { number: `${num(d.run.profit)} profit`, words: `${d.run.scu} SCU from ${d.run.from} to ${d.run.to}` } }) }),
      () => card({ title: 'What it is for', size: 's', number: num(d.uses.all), unit: 'blueprints', line: `use ${d.name}`, link: { words: 'See all blueprints', go: ['blueprints', { material: d.name }] },
        side: tiles([{ picture: 'armor', number: d.uses.armor, name: 'armor pieces' }, { picture: 'part', number: d.uses.parts, name: 'parts and tools' }, { picture: 'gun', number: d.uses.guns, name: 'ship guns' }], { look: 'counts', across: 3 }) }),
    ],
  };
}
