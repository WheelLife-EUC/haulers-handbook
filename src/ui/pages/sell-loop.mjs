// One trade loop: its flights one after the other, what each brings, and the button that leads through it round after round.
import { age, answer, block, button, card, facts, link, main, note, num, plural, sceneFor, short, steps } from '../parts/index.mjs';
import { asks } from './shared-sell-runs.mjs';
import { toRun, LOSS } from './shared-sell-run.mjs';
import { along, alongOf } from './shared-along.mjs';
import { marker } from './shared-danger.mjs';
import { LOOPS, begin, doubts, hourly, lasts, newsNote, where } from './shared-sell-loop.mjs';

export const title = ({ all: { loop: l } }) => (l ? `Loop from ${short(l.stops[0])}` : 'One loop');
export const lists = ['cargo'];
export async function load(view) { const [all, hand, news, beside] = await Promise.all([view.call('loop', view.params.loop), view.call('followed'), view.call('loopNews'), alongOf(view, 'alongLoop', view.params.loop)]); const on = hand?.loop?.key === view.params.loop ? hand : null; return { along: beside, all, on, news: on && news }; }

export function draw(view, d) {
  const { all, on } = d; if (all.ask) return asks(view, all);
  const { loop: l, with: means } = all; const scene = sceneFor({ page: 'sell-runs' });
  if (!l) return { scene, left: [() => answer({ at: 'column', words: 'This loop no longer pays', rest: 'One of its flights has nothing left that brings a profit.' }), () => newsNote(view, d.news), () => main({ words: 'Show all loops', sign: 'list', go: LOOPS })] };
  const wide = view.form === 'wide'; const bad = doubts(l, means.ship?.name); const dearest = Math.max(...l.legs.map((x) => x.cost));
  const flight = (x, i) => ({ title: `${num(x.scu)} SCU of ${x.name} to ${short(x.to)}`, sign: 'crate', state: on?.loop.n === i ? 'now' : 'next', go: toRun(x),
    line: `+${num(x.profit)}, ~${num(x.minutes)} min`, lines: [`Buy at ${short(x.from)} for ${num(x.from.price)} each${x.from.stock == null ? '' : `, ${num(x.from.stock)} in stock`}. Sell for ${num(x.to.price)} each${x.to.demand == null ? ', room not known' : `, room for ${num(x.to.demand)}`}.`] });
  const wrong = () => facts([...bad, { sign: 'warn', tone: 'care', words: LOSS(dearest) }], { most: 4, key: 'wrong' });
  return {
    scene,
    left: [
      () => answer({ at: 'column', number: hourly(l), unit: 'aUEC an hour', rest: `${num(l.profit)} profit in a round of ~${num(l.minutes)} min, in ${l.system}`, lines: [age(l.oldest, { look: 'full' })] }),
      () => main(on ? { words: 'Go on', sign: 'route', go: ['sell', { tab: 'runs', run: on.id }] } : { words: 'Start this loop', sign: 'route', go: () => begin(view, l) }),
      () => newsNote(view, d.news),
      () => on && note({ sign: 'check', key: 'where', words: `${where(on.loop)}.` }), () => on && link({ words: 'Stop the loop', sign: 'close', go: async () => { await view.unfollow(); view.again(); } }),
      () => facts([{ sign: 'wallet', words: `You need ${num(l.need)} aUEC to begin` }, { sign: 'trade', words: `Good for ${lasts(l)} ${l.holds === 1 && !l.more ? 'round' : 'rounds'} before a shop runs low` }, { sign: 'lift', words: `Loading costs ~${num(l.fee)} a round, it is off already` }], { key: 'numbers' }),
      () => !on && note({ sign: 'over', key: 'by itself', words: 'Each flight stands over the game. When it is sold the next one comes by itself, with the cargo that pays best then.' }),
      () => marker(view, l.stops),
      () => !wide && block({ title: 'What can go wrong', key: 'wrong', parts: [wrong()] }),
    ],
    third: wide ? [() => block({ title: 'What can go wrong', key: 'wrong', parts: [wrong()] })] : null,
    cards: [() => card({ key: 'flights', title: `${plural(l.legs.length, 'flight')}, then again from the start`, parts: [steps({ about: 'The flights of the loop', rows: l.legs.map(flight) })] })],
    foot: [() => along(view, d.along)],
  };
}
