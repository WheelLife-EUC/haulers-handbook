// Home as the player chose it (look/window-a/home.png), out of nothing but the parts.
import { answer, block, card, crates, flight, gauge, h, main, now, num, picture, plural, rough, span, start, timeline, trip, few } from '../../../src/ui/parts/index.mjs';
import { home, you } from './data.mjs';

export const title = 'What should I do now?';
export const typed = { words: 'Search anything' };
export const load = () => home;
/** "Insurance claim: Vulture" is "Vulture, insurance claim" on the line of time: what comes first is what one waits for. */
const waits = ({ id, text, until }) => { const [kind, name] = text.includes(': ') ? text.split(': ') : text.split(' at '); return { id, at: until, words: `${name}, ${kind.toLowerCase()}`, sign: /claim/i.test(kind) ? 'ship' : 'ore', go: ['progress', { tab: 'timers' }] }; };

export function draw(view, { job, timers, rank, run, best, open }) {
  const jobs = Math.ceil(rank.need / rank.gives);
  return {
    scene: 'home',
    head: [
      () => answer({ words: `Deliver ${num(job.of - job.done)} more ${job.unit}`, rest: `of ${job.what} to ${job.to}`, check: job.there && 'you are there' }),
      () => crates({ have: job.done, of: job.of, unit: job.unit, lines: [[h('b', `${job.done} of ${job.of}`), ' delivered'], [h('b', span(job.endsAt - now())), ' left']] }),
      () => h('p.quiet', `${job.title} for ${job.from}`),
    ],
    left: [
      () => main({ sign: 'crate', words: 'Open the job', go: ['jobs', { tab: 'job', byGame: true }] }),
      () => block({ title: 'Nothing is ready yet', parts: timeline({ marks: [...timers.map(waits), { id: 'job', at: job.endsAt, words: 'Your job ends', sign: 'crate' }] }) }),
      () => block({ title: `${start(few(jobs))} ${jobs === 1 ? 'job' : 'jobs'} to your next rank`, at: 'foot', not: 'wide', parts: [gauge({ have: rank.have, of: rank.of, long: `You have ${num(rank.have)} of ${num(rank.of)}` }), h('p.soft', `${rank.name} with ${rank.company}`)] }),
    ],
    cards: [
      () => card({ title: 'Best run for your ship', size: 'l', number: num(run.profit), unit: 'profit', line: `${run.scu} SCU of ${run.commodity}`, age: run.oldest, link: { sign: 'route', words: 'See all runs', go: ['sell', { tab: 'runs' }] },
        facts: [{ sign: 'clock', words: `${flight(run.way)} to get there${run.way.jumps ? ', plus the jump tunnel' : ''}` }, !run.safe && { sign: 'warn', tone: 'care', words: 'No safe zone there' }, { sign: 'wallet', words: `Costs ${num(run.cost)} of your ${num(you.money)}` }, { sign: 'swap', words: `+${num(run.back)} on the way back`, only: 'wide' }],
        side: trip({ look: 'worlds', about: `Buy at ${run.from.short}, sell at ${run.to.short}`, stops: [{ name: run.from.short, line: `buy at ${num(run.from.price)}`, ball: run.from.ball }, { name: run.to.short, line: `sell at ${num(run.to.price)}`, ball: run.to.ball, behind: run.to.behind }], back: { words: `+${num(run.back)}`, line: 'on the way back' } }) }),
      () => card({ title: 'Best job for the time', size: 'l', number: rough(best.net, 1), unit: `in ${best.minutes} min`, line: best.title, link: { sign: 'list', words: `All ${plural(open, 'job')} open to you`, go: ['jobs', { tab: 'can' }] },
        facts: [{ sign: 'jump', words: `In ${best.systems[0]}, one jump away` }, best.fits && { sign: 'check', tone: 'good', words: `Its ${best.box} SCU boxes fit your ship` }, best.rough && { sign: 'about', words: 'Rough pay, can be half or double' }],
        side: picture({ name: 'crates', dim: true, slim: '12% 50%' }), rise: 'crate' }),
    ],
  };
}
