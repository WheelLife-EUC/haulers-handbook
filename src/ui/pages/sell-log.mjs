// Your trade log: what every purchase and sale of cargo brought, which run paid best and which goods. The helper writes it by itself from the money the game tells; here it is only read, or deleted.
import { answer, buttons, card, fold, h, howOld, kept, link, main, note, num, plural, rows, since, sure } from '../parts/index.mjs';

export const title = 'Your trade log';
export const every = 60;
export async function load(view) { return { log: await view.call('tradeLog') }; }
export const find = (text, view, { log }) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return words.length ? log.goods.filter((g) => words.every((w) => g.name.toLowerCase().includes(w))).map((g) => ({ name: g.name, sign: 'crate', line: brought(g), address: ['sell', { tab: 'worth', id: g.id }] })) : null; };

const FIRST = 3; const TRADES = 4; const RUNS = ['sell', { tab: 'routes' }]; const GAME = ['settings', { tab: 'game' }];
const brought = (x) => (x.made === null ? 'cost not known' : x.made < 0 ? `lost ${num(-x.made)} aUEC` : `made ${num(x.made)} aUEC`);
const sign = (n) => (n === null ? null : n > 0 ? `+${num(n)}` : num(n));

export function draw(view, { log }) {
  const asks = kept('delete the log', false); const known = log.goods.some((g) => g.made !== null);
  const take = async (words, keys = null) => { const was = await view.call('removeTrades', keys); asks.value = false; view.again(); view.toast(words, { undo: async () => { await view.call('restoreTrades', was); view.again(); } }); };
  const off = () => !log.on && note({ sign: 'crate', words: 'The helper does not keep track of your cargo now, so it notes no trade.', buttons: [{ words: 'Open the switch', key: 'cargo switch', go: GAME }] });
  const connect = () => log.on && !view.settings.game && note({ sign: 'plug', words: 'Not connected to the game.', line: 'The helper sees what you pay and get only there.', buttons: [{ words: 'Connect it', key: 'connect', go: GAME }] });
  if (!log.rows.length) return { scene: 'hangar', left: [
    () => answer({ at: 'column', words: 'No trade noted yet', rest: 'Buy or sell cargo while the game is connected, and it stands here by itself.' }), () => main({ words: 'Trade runs', sign: 'trade', go: RUNS }), off, connect,
  ] };
  const way = (r) => ({ id: `${r.id} ${r.from.place} ${r.to.place}`, name: r.name, line: `${r.from.short} to ${r.to.short}, ${r.times > 1 ? `${num(r.times)} times` : 'once'}, last ${howOld(r.at, 'ago')}`, number: sign(r.made), unit: r.made === null ? null : 'aUEC', ...(r.made === null && { line: `${r.from.short} to ${r.to.short}, cost not known` }) });
  const kind = (g) => ({ id: g.id, go: ['sell', { tab: 'worth', id: g.id }], name: g.name, line: g.made === null ? `${num(g.scu)} SCU sold, cost not known` : `${num(g.scu)} SCU sold, last ${howOld(g.at, 'ago')}`, number: sign(g.made), unit: g.made === null ? null : 'aUEC' });
  const one = (r) => ({ id: r.keys[0], sign: 'crate', name: `${r.way === 'buy' ? 'Bought' : 'Sold'} ${num(r.scu)} SCU ${r.name}`, number: num(r.sum), unit: 'aUEC', line: [r.place?.short, howOld(r.at, 'ago'), r.about && 'by the reported price', r.way === 'sell' && brought(r)].filter(Boolean).join(', '),
    button: { words: 'Remove', ear: `Remove ${r.name}, ${howOld(r.at, 'ago')}`, go: () => take('This trade is off the log.', r.keys) } });
  return {
    scene: 'hangar', about: { about: 'the trade log', title: 'What is in the log', lines: ['Cargo you bought and sold while the game was connected, and what you ticked on a run.', 'Profit is what a sale brought without what that cargo had cost. Where nobody knows the cost, no profit stands there.', 'What a station takes for loading is not counted.'] },
    left: [
      () => (known ? answer({ at: 'column', number: num(Math.abs(log.made)), unit: `aUEC ${log.made < 0 ? 'lost' : 'profit'}`, rest: `from cargo ${since(log.since)}`, lines: ['Worked out from your money.', log.open > 0 && `For ${plural(log.open, 'sale')} the cost is not known.`].filter(Boolean) })
        : answer({ at: 'column', words: log.goods.length ? 'Sold, but the cost is not known' : 'Bought, and nothing sold yet', rest: 'The profit stands here after your next sale.' })),
      () => main({ words: 'Trade runs', sign: 'trade', go: RUNS }), off, connect,
      () => (asks.value ? sure({ words: 'Delete the whole log?', yes: 'Delete it', no: 'Keep it', go: () => take('The log is deleted.'), close: () => { asks.value = false; view.redraw(); } }) : buttons([{ words: 'Delete the log', kind: 'small', key: 'delete log', go: () => { asks.value = true; view.redraw(); } }])),
    ],
    cards: [
      log.routes.length > 0 && (() => card({ key: 'best runs', title: 'What paid you best', parts: [rows({ about: 'What paid you best', key: 'routes', first: FIRST, rows: log.routes.map(way) })] })),
      log.goods.length > 1 && (() => card({ key: 'goods', title: 'By cargo', parts: [rows({ about: 'By cargo', key: 'goods', first: FIRST, rows: log.goods.map(kind) })] })),
      () => card({ key: 'trades', title: 'Every trade', parts: [rows({ about: 'Every trade', key: 'trades', first: TRADES, rows: log.rows.map(one) })] }),
    ],
  };
}
