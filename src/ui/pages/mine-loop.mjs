// One loop of mining or salvage: its round step by step, what it brings, and the button that leads through it again and again.
import { age, answer, block, card, facts, link, main, note, num, sceneFor, steps } from '../parts/index.mjs';
import { caution, marker } from './shared-danger.mjs';
import { newsNote } from './shared-sell-loop.mjs';
import { flight, goods, hourly, inRow, known, loopsOf, round, scu, begin, times, toDig } from './shared-mine-loop.mjs';

export const title = ({ row }) => (row ? `Loop at ${row.area.name}` : 'One loop');
export const lists = ['cargo', 'mining'];
export async function load(view) {
  const [hand, all, news] = await Promise.all([view.call('followed'), view.call('dig', view.params.dig), view.call('loopNews')]); const on = hand?.kind === 'dig' && hand.id === view.params.dig ? hand : null;
  return { all, row: all.row ?? null, on, news: on && news };
}
const stopIt = async (view, on) => { await view.unfollow(); view.toast('The loop is stopped.', { button: { words: 'Go back to it', go: () => view.follow({ kind: 'dig', id: on.id }) } }); view.again(); };
const tick = async (view, on) => { await view.call('stepDone', { n: on.n }); view.toast(`Done: ${on.step.title}.`, { undo: () => view.call('stepDone', { undo: true }) }); view.again(); };

export function draw(view, d) {
  const { all, row: r, on } = d; const scene = sceneFor({ kind: r?.what ?? all.what });
  if (!r && !on) return { scene, left: [() => answer({ at: 'column', words: all.other ? 'Another shop pays better now' : 'This loop no longer pays', rest: all.other ? 'Prices have changed since. The field is the same.' : 'Nobody buys what lies there now.' }), () => main(all.other ? { words: 'Show it', sign: 'right', go: toDig(all.other) } : { words: 'Show all loops', sign: 'list', go: loopsOf(all.what) })] };
  const mining = (r?.what ?? all.what) === 'mining';
  const plan = r && [
    { title: `Fly to ${r.area.spot}`, sign: 'route', line: `${flight(r.out)} of quantum travel` },
    { title: mining ? `Fill your ${all.ship.name} with ore` : `Scrape hulls until your ${all.ship.name} is full`, sign: mining ? 'ore' : 'wreck', line: `${num(all.ship.size)} SCU, ~${num(r.work)} min` },
    r.station && { title: `Have it refined at ${r.station.short}`, sign: 'refinery', line: `~${scu(r.back)} SCU come back: ${goods(r, 4)}` },
    { title: `Sell it at ${r.shop.short}`, sign: 'trade', line: `${mining && r.every > 1 ? `After every ${num(r.every)} rounds` : 'Every round'}, ${mining ? `${round(r)} for each round` : `${scu(r.back)} SCU at ${num(r.goods[0].price)} each`}` },
  ].filter(Boolean);
  const live = on && on.steps.map((s) => ({ title: s.title, sign: s.sign, state: s.done ? 'done' : s.n === on.n ? 'now' : 'next', line: s.how[0] ?? null }));
  const wrong = () => facts([
    r?.unsafe && { sign: 'warn', tone: 'care', words: `No police in ${r.area.system}: other players may attack you` }, mining && r && !r.here && all.carry && all.carry.name !== all.ship.name && { sign: 'ship', words: `The ${all.ship.name} has no room for boxes: sell with your ${all.carry.name}` },
    mining && r && !r.here && !all.carry && { sign: 'ship', words: `You need a ship with ${scu(Math.ceil(r.back * r.every))} SCU of room to sell it` }, mining && r?.cost == null && { sign: 'question', words: 'The fee of the refinery is not known yet' }, r && !r.room && { sign: 'question', words: 'Nobody has reported how much the shop still takes' }, !mining && { sign: 'question', words: 'No list says how much one wreck has' },
  ].filter(Boolean), { most: 4, key: 'wrong' });
  return {
    scene,
    left: [
      () => r ? answer({ at: 'column', number: hourly(r), unit: 'aUEC an hour', rest: `${round(r)} in a round of ~${num(r.minutes)} min, in ${r.area.system}`, lines: [age(r.oldest, { look: 'full' })] }) : answer({ at: 'column', words: on.title, rest: 'Prices have changed since you began. The steps stay the same.' }),
      () => main(on ? { words: 'Done, what is next?', sign: 'check', key: 'done', go: () => tick(view, on) } : { words: 'Start this loop', sign: 'route', go: () => begin(view, r) }),
      () => newsNote(view, d.news),
      () => on && note({ sign: 'check', key: 'where', words: `Round ${num(on.loop.lap)}, step ${num(on.n)} of ${num(on.of)}.` }), () => on && link({ words: 'Stop the loop', sign: 'close', go: () => stopIt(view, on) }),
      () => !on && note({ sign: 'over', key: 'by itself', words: 'Each step stands over the game, and after the last one the next round begins by itself.' }),
      () => caution(r?.marked), () => r && marker(view, [r.area, r.station, r.shop].filter(Boolean)),
      () => all.fill && block({ title: 'How long to fill it?', key: 'fill', parts: [note({ sign: 'clock', key: 'known', words: known(all.fill) }), inRow(times(view, all))] }),
    ],
    cards: [() => card({ key: 'round', title: on ? `Round ${num(on.loop.lap)}` : 'One round, then again', parts: [steps({ about: 'The steps of a round', rows: live ?? plan })] }), () => card({ key: 'wrong', title: 'Good to know', parts: [wrong()] })],
  };
}
