// One tier of things to do: each with what one does, what it gives, with whom, how long, how dangerous it is and whether one is ready. A press opens its page with every step. The top tier has the lights of the Executive Hangar and the gold beside it.
import { answer, block, card, facts, howOld, main, num, rows, short } from '../parts/index.mjs';
import { follow, toMap } from './shared-earn.mjs';
import { gives, howLong, over, people, quiet, ready, toPage } from './shared-activities.mjs';
import { opening } from './shared-progress-2.mjs';

const TIER = { top: 'The biggest things to do', second: 'What fills a good evening', third: 'What is easy fun' };
export const title = (d, view) => TIER[view?.params?.tab] ?? TIER.top;
export const every = 30; // the clock of the hangar
export async function load(view) {
  const tier = view.params.tab; const [all, on, hangar] = await Promise.all([view.call('activities', { tier }), view.followed(), tier === 'top' ? view.call('hangar') : null]);
  return { ...all, tier: all.tiers.find((t) => t.id === tier), on, hangar };
}
export const find = (text, view, { rows: all }) => all.filter((a) => `${a.name} ${a.does}`.toLowerCase().includes(text.toLowerCase())).map((a) => ({ name: a.name, sign: 'star', line: a.does, address: toPage(a) }));

const upper = (text) => text[0].toUpperCase() + text.slice(1);
/** With whom, how long and how dangerous, in one short sentence. */
const size = (a) => `${upper([people(a), howLong(a), a.riskName.toLowerCase()].filter(Boolean).join(', '))}.`;
function row(view, a, on) {
  const is = ready(a, view); const { words, go, pressed } = over(view, a, on, follow);
  return { id: a.id, name: a.name, sign: is.sign, line: [a.does, gives(a), size(a), is.words].filter(Boolean), go: toPage(a), button: a.map ? toMap(a.map, { small: true, name: a.name }) : a.follow && a.state !== 'done' ? { kind: 'small', sign: 'over', words: pressed ? 'Is shown' : 'Show', ear: `${words}: ${a.name}`, hint: words, pressed, key: `over ${a.id}`, go } : null };
}

/** The gold: the jobs in which one takes it off a locked ship, and the run that trades in it. What nobody can vouch for in 5.0 is said. */
function gold(view, { rows: all, gold: run }) {
  const heist = all.find((a) => a.id === 'gold-run'); const jobs = heist?.jobs ?? [];
  return block({ title: 'Gold runs', key: 'gold', parts: [
    quiet(jobs.length ? 'Players reported gold here before 5.0. The job list only says cargo.' : heist?.state === 'gone' ? 'The gold job of Bit Zeros is not in the job list of 5.0.' : view.missing('jobs') === 'never' ? 'The jobs could not be loaded.' : 'The jobs are on their way.'),
    jobs.length > 0 && rows({ about: 'The jobs for it', look: 'one', key: 'gold jobs', heads: { name: 'Job', number: 'To take it' }, rows: [...jobs].sort((x, y) => x.cost - y.cost).map((j) => ({ id: j.uuid, name: j.title, sign: 'job', number: j.cost ? num(j.cost) : null, go: ['jobs', { tab: 'job', id: j.uuid }] })) }),
    run ? facts([{ sign: 'trade', words: `Trading in Gold: ${num(run.profit)} profit`, more: `Prices ${howOld(run.oldest)}`, go: ['sell', { tab: 'runs', run: run.key }] }]) : !view.missing('cargo') && quiet('Nobody reports a run with Gold that fits your ship and money.'),
  ] });
}
export function draw(view, d) {
  const { tier, on } = d; const top = tier.id === 'top'; const narrow = view.form === 'narrow'; const all = [...d.rows].sort((x, y) => (x.state === 'done') - (y.state === 'done')); const open = all.filter((a) => a.state === 'yes').length;
  const more = top ? [() => gold(view, d), () => opening(view, d.hangar)] : [];
  return {
    scene: { top: 'lights', second: 'cave', third: 'gate' }[tier.id], long: true,
    about: { about: 'the tiers', title: 'What makes a tier', lines: [d.rule, 'A press on a name opens its page with every step. "Map" draws the way there, point by point.', 'Where no time stands, nobody has said how long it takes.', 'How dangerous something is: for ways to earn as their page says, for the rest by what its goal warns of.'] },
    head: [() => answer({ words: tier.head, rest: tier.says })],
    left: [() => main({ words: 'Pick one for me', sign: 'star', go: ['activities', { tier: tier.id }] }), ...(narrow ? [] : more)],
    right: [() => card({ title: open ? `You can start ${num(open)} of ${num(all.length)} now` : 'Each of them needs something first', key: 'tier', parts: rows({ about: tier.name, key: `tier ${tier.id}`, rows: all.map((a) => row(view, a, on)) }) })],
    foot: narrow ? more : [],
  };
}
