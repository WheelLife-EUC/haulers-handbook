// Your refinery orders: what each one gave, what it cost and how long it took, and what a refinery takes for 1 SCU. Nobody publishes that, so it is counted from the player's own orders, which the helper reads off the terminal.
import { ages, answer, buttons, card, howOld, kept, main, note, num, plural, rough, rows, sceneFor, since, span, sure, table } from '../parts/index.mjs';

export const title = 'Your refinery orders';
export const lists = ['cargo'];
export const every = 60;
export async function load(view) { return { log: await view.call('orderLog') }; }
export const find = (text, view, { log }) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); const goods = new Map(log.rows.flatMap((r) => r.goods).map((g) => [g.id, g])); return words.length ? [...goods.values()].filter((g) => words.every((w) => g.name.toLowerCase().includes(w))).map((g) => ({ name: g.name, sign: 'refinery', address: ['sell', { tab: 'worth', id: g.id }] })) : null; };

const FIRST = 4; const REFINE = ['mine', { tab: 'refine' }]; const HOVER = ['settings', { tab: 'panel' }];
const scu = (n) => num(Math.round(n * 10) / 10);
const nameOf = (r) => { const [first, ...more] = r.goods; return !first ? 'An order, goods not read' : `${scu(first.scu)} SCU ${first.name}${more.length ? ` and ${num(more.length)} more` : ''}`; };

export function draw(view, { log }) {
  const asks = kept('delete the orders', false); const reads = view.settings.hover && view.settings.readRefinery;
  const take = async (words, keys = null) => { const was = await view.call('removeOrders', keys); asks.value = false; view.again(); view.toast(words, { undo: async () => { await view.call('restoreOrders', was); view.again(); } }); };
  const off = () => !reads && note({ sign: 'eye', key: 'reading is off', words: 'The helper does not read the refinery terminal now.', buttons: [{ words: 'Open the switch', key: 'reading switch', go: HOVER }] });
  if (!log.rows.length) return { scene: sceneFor({ page: 'mine-refine' }), left: [() => answer({ at: 'column', words: 'No refinery order noted yet', rest: 'Rest the mouse on your order at the terminal, and it stands here with its cost and its time.' }), () => main({ words: 'Refine or sell raw', sign: 'refinery', go: REFINE }), off] };
  const fee = (x) => ({ words: x.fee == null ? null : num(Math.round(x.fee)), none: 'not known', value: x.fee });
  const side = (key, head, list) => list.length > 0 && (() => card({ key, title: head, parts: [table({ about: head, key, sort: false, heads: [{ id: 'name', words: key === 'by refinery' ? 'Refinery' : 'Method' }, { id: 'times', words: 'Orders', side: 'right', spare: true }, { id: 'scu', words: 'SCU', side: 'right' }, { id: 'cost', words: 'Paid', side: 'right', spare: true }, { id: 'fee', words: 'Fee for 1 SCU', side: 'right', sort: 'up' }],
    rows: list.map((x) => ({ id: x.name, cells: { name: x.name, times: x.times, scu: { words: scu(x.scu), value: x.scu }, cost: { words: x.cost == null ? null : num(x.cost), none: 'not known', value: x.cost }, fee: fee(x) } })) })] }));
  const one = (r) => ({ id: r.key, sign: 'refinery', name: nameOf(r), number: r.worth == null ? null : rough(r.worth), unit: r.worth == null ? null : 'aUEC',
    line: [r.place, r.method, r.time && span(r.time), r.cost ? `fee ${num(r.cost)}` : 'fee not known', howOld(r.at, 'ago')].filter(Boolean).join(', '), button: { words: 'Remove', ear: `Remove ${nameOf(r)}, ${howOld(r.at, 'ago')}`, go: () => take('This order is off the log.', [r.key]) } });
  return {
    scene: sceneFor({ page: 'mine-refine' }), about: { about: 'the refinery orders', title: 'What is in the log', lines: ['Orders that the helper read at the terminal, and those you typed in.', 'The worth is what the refined goods bring today at the best price that players reported.', 'Nobody publishes what a refinery charges. What stands here comes from your own orders and stays on this PC.'] },
    left: [
      () => (log.left != null ? answer({ at: 'column', number: rough(log.left), unit: 'aUEC', rest: `is what ${plural(log.times, 'order')} ${since(log.since)} ${log.times === 1 ? 'brings' : 'bring'} after the fees`, lines: [`${scu(log.scu)} SCU at the best reported price, ${ages([log.priced])}.`, log.free > 0 && `For ${plural(log.free, 'order')} the fee is not known.`, log.open > 0 && `${plural(log.open, 'order')} without a price ${log.open === 1 ? 'is' : 'are'} not counted.`].filter(Boolean) })
        : answer({ at: 'column', words: plural(log.times, 'order'), rest: `noted ${since(log.since)}` })),
      () => main({ words: 'Refine or sell raw', sign: 'refinery', go: REFINE }), off,
      () => (asks.value ? sure({ words: 'Delete the whole log?', yes: 'Delete it', no: 'Keep it', go: () => take('The log is deleted.'), close: () => { asks.value = false; view.redraw(); } }) : buttons([{ words: 'Delete the log', kind: 'small', key: 'delete log', go: () => { asks.value = true; view.redraw(); } }])),
    ],
    cards: [side('by refinery', 'What each refinery took', log.places), side('by method', 'What each method took', log.methods), () => card({ key: 'orders', title: 'Every order', parts: [rows({ about: 'Every order', key: 'orders', first: FIRST, rows: log.rows.map(one) })] })].filter(Boolean),
  };
}
