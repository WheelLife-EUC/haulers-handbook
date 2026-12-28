// Which ship pays for itself? Every ship that brings more an hour than theirs, with its price, how long that takes to come back, and whether renting it is smarter.
import { age, answer, button, buyAt, card, main, note, num, plural, rough, table, tag, toggle } from '../parts/index.mjs';
import { inRow } from './shared-mine-loop.mjs';
import { ADVICE, hours, kindName, nowWords, toShop } from './shared-ships.mjs';

export const title = 'Which ship pays for itself?';
export const lists = ['ships', 'cargo'];
export const load = async (view) => view.call('paysOff', { all: view.params.show === 'all' });

const HEADS = [
  { id: 'ship', words: 'Ship', sort: 'up' }, { id: 'hour', words: 'An hour', side: 'right', sort: 'down', not: 'narrow' }, { id: 'gain', words: 'More an hour', side: 'right', sort: 'down' }, { id: 'price', words: 'Price', side: 'right', sort: 'up', not: 'narrow' },
  { id: 'back', words: 'Pays off in', side: 'right', sort: 'up' }, { id: 'have', words: 'You have it in', side: 'right', sort: 'up', not: 'narrow' }, { id: 'rent', words: 'Rent a day', side: 'right', sort: 'up', not: 'narrow', none: 'no rental' }, { id: 'advice', words: 'Smarter', sort: 'up', not: 'narrow' },
];
const ORDER = Object.keys(ADVICE);
function cells(r, d) {
  const { way, full } = r; const [words, tone] = ADVICE[r.advice] ?? [null, null];
  return {
    ship: { words: r.name, value: r.name, line: [`Sold at ${buyAt(r.buy)}`, r.crew && `crew of ${num(r.crew)}`].filter(Boolean).join(', ') }, hour: { words: way.perHour > 0 ? rough(way.perHour) : null, value: way.perHour, line: `${kindName(way.kind)}${way.sure === 'guess' ? ', a guess' : ''}` },
    gain: { words: r.gain > 0 ? rough(r.gain) : r.gain == null ? null : 'nothing yet', value: r.gain, none: 'not known', line: full && full.gain > 0 ? `${rough(full.gain)} with a full hold` : null }, price: { words: num(r.buy.price), value: r.buy.price, line: age(r.buy, { how: 'row' }) },
    back: { words: r.payback && hours(r.payback), value: r.payback, none: 'not yet', line: full?.payback ? `${hours(full.payback)} with ${rough(full.need)} for goods` : null }, have: { words: r.afford === 0 ? 'now' : hours(r.afford), value: r.afford, none: 'not known' },
    rent: { words: r.rent && num(r.rent.price), value: r.rent?.price ?? null, line: r.rent && [buyAt(r.rent), d.money != null && r.rent.cost > d.money && `${num(r.rent.cost - d.money)} short`].filter(Boolean).join(', ') }, advice: { words: words && tag(words, { tone }), value: r.advice ? ORDER.indexOf(r.advice) : null, none: 'not known' },
  };
}
/** What to do now: buy, else rent, else save, else keep the ship they have. */
const first = (d) => ['buy', 'rent', 'lease', 'save'].map((x) => d.rows.find((r) => r.advice === x)).find(Boolean) ?? null;
const SAYS = { buy: (r) => `Buy the ${r.name}`, rent: (r) => `Rent the ${r.name}`, lease: (r) => `Save up to rent the ${r.name}`, save: (r) => `Save up for the ${r.name}` };
const why = (r, d) => ({ buy: `It brings ${rough(r.gain)} aUEC more an hour, so its price is back in about ${hours(r.payback).replace('~', '')} of play.`, rent: `In an evening of ${d.evening} hours it brings more than its ${num(r.rent?.price)} aUEC. Buying it would take ${hours(r.payback)} to come back.`, lease: `A day costs ${num(r.rent?.price)} aUEC, ${num(r.rent?.cost - d.money)} more than you have. An evening with it brings more than that.`, save: `${r.afford ? `You have the money in ${hours(r.afford)}. ` : 'Keep some money for goods, too. '}Then it is paid for after ${hours(r.payback)}.` })[r.advice];

export function draw(view, d) {
  const all = view.params.show === 'all'; const top = first(d); const own = d.ship?.name; const [soonest] = d.rows.filter((r) => r.full?.payback).sort((a, b) => a.full.payback - b.full.payback);
  const asks = () => view.need({ ship: 'to hold the others against it', money: 'to know how much goods you can buy' });
  const every = () => (d.dear > 0 || all) && toggle({ words: 'Also ships that cost more and carry no more', key: 'all', on: all, onturn: (on) => view.set({ show: on ? 'all' : null }) });
  if (!d.rows.length) return { scene: 'space', head: [() => answer({ words: d.now ? `Keep your ${own ?? 'ship'}` : 'What do you make now?', rest: d.now ? 'No ship in the shops brings more in trade, mining or salvage.' : 'With your ship and your money this page can compare.' }), asks], left: [() => main({ words: 'Best money now', sign: 'coin', go: ['jobs', { tab: 'money' }] })] };
  return {
    scene: 'space', long: true, whole: true,
    head: [
      () => answer(top ? { words: SAYS[top.advice](top), rest: why(top, d) } : d.now ? { words: `Keep your ${own ?? 'ship'} for now`, rest: soonest ? `With your money no ship is paid for within ${d.long} hours. The ${soonest.name} would be in ${hours(soonest.full.payback)}, once you have ${rough(soonest.full.need)} aUEC for goods.` : `No ship is paid for within ${d.long} hours of play.` } : { words: 'What do you make now?', rest: 'With your ship and your money this page can compare.' }),
      () => inRow(top && (['save', 'lease'].includes(top.advice) ? button({ words: `Open the ${top.name}`, sign: 'ship', kind: 'small', key: 'top', go: ['ships', { id: top.id }] }) : button({ ...toShop(top[top.advice], top.id, { rent: top.advice === 'rent' }), kind: 'small', key: 'top' })), every()), asks,
    ],
    foot: [
      () => card({ key: 'pays', title: d.now ? `${plural(d.rows.length, 'ship')} that can bring more` : plural(d.rows.length, 'ship'), parts: [table({ about: 'Which ship pays for itself', key: 'pays', sort: 'back', first: 10, heads: HEADS, rows: d.rows.map((r) => ({ id: r.id, go: ['ships', { id: r.id }], cells: cells(r, d) })) })] }),
      () => d.now && note({ sign: 'coin', key: 'now', words: nowWords(d) }),
      () => note({ sign: 'info', key: 'how', words: `Worked out from trade, mining and salvage only: no list says what a ship adds to jobs or fights. ${d.less > 0 ? `${plural(d.less, 'more ship', 'more ships')} looked at ${d.less === 1 ? 'brings' : 'bring'} no more than yours.` : ''}`.trim() }),
    ],
  };
}
