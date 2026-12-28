// All hauling jobs that go the same way as one trade run or trade loop, side by side: how well each fits, what it brings along, what that costs of the trade goods and what is left of its pay.
import { answer, card, main, note, num, plural, rough, sceneFor, table, tag } from '../parts/index.mjs';
import { alongOf, asked, cargo, costs, EXACT, goes, TIGHT, unsure } from './shared-along.mjs';
import { bad, jobAt, sum } from './shared-jobs.mjs';

export const title = 'Jobs that go the same way';
export const lists = ['cargo', 'jobs'];
export const load = ({ call, params: p }) => alongOf({ call }, p.run ? 'alongRun' : 'alongLoop', p.run ?? p.loop, asked(p));

const FIT = { both: ['Your stops', 5, 'good'], stop: ['One end known', 4], planet: ['Same planet', 3], some: ['Maybe the planet', 2], system: ['Same star system', 1] };
const HEADS = [
  { id: 'job', words: 'Job', sort: 'up' }, { id: 'fit', words: 'How it fits', sort: 'down', not: 'narrow' }, { id: 'pay', words: 'Pays', side: 'right', sort: 'down' }, { id: 'cargo', words: 'Brings', sort: 'up', none: 'not known', not: 'narrow' },
  { id: 'lost', words: 'Lost profit', side: 'right', sort: 'up', none: 'not known', not: 'narrow' }, { id: 'adds', words: 'Left of it', side: 'right', sort: 'down', none: 'not known', not: 'narrow' },
];
const FIRST = 8;
const list = (view, all, hold) => table({ about: title, key: 'along', first: FIRST, heads: HEADS, rows: all.map((r) => { const [words, value, tone] = FIT[r.level]; const narrow = view.form === 'narrow'; return { id: r.uuid, go: jobAt(r.uuid), cells: {
  job: { words: r.title, value: r.title, line: [r.from, narrow && goes(r), unsure(r) && 'not known yet if it is open to you', r.illegal && 'illegal'].filter(Boolean).join(', ') }, fit: { words: tag(words, { tone }), value, line: goes(r) }, pay: { words: sum(r), value: r.net },
  cargo: { words: cargo(r), value: r.load.max, line: r.load.max > hold && TIGHT }, lost: r.lost == null ? {} : { words: r.lost ? rough(r.lost) : 'none', value: r.lost, line: r.free > 0 && `${r.up ? 'up to ' : ''}${num(r.free)} SCU stay behind` }, adds: r.adds == null ? {} : { words: rough(r.adds), value: r.adds } } }; }) });
const out = ({ away, shut, big, illegal }) => [away && `${num(away)} ${away === 1 ? 'goes' : 'go'} another way`, shut && `${num(shut)} ${shut === 1 ? 'is' : 'are'} not open to you`, big && `${num(big)} ${big === 1 ? 'does' : 'do'} not fit in your ship`, illegal && `${num(illegal)} ${illegal === 1 ? 'is' : 'are'} illegal`].filter(Boolean);

export function draw(view, { got }) {
  const { rows, counts, stops } = got; const p = view.params; const scene = sceneFor({ page: 'sell-runs' }); const left = out(counts); const without = () => left.length > 0 && note({ sign: 'info', key: 'left out', words: `Left out, by their names: ${left.join(', ')}.` });
  if (!rows.length) return { scene, left: [() => answer({ at: 'column', words: 'No job goes this way', rest: 'None that is known, open to you and fits in your ship.' }), () => main({ words: 'Jobs for you', sign: 'job', go: ['jobs', { tab: 'can' }] }), without] };
  return {
    scene, long: true, whole: true, head: [() => answer({ words: `${plural(rows.length, 'job')} on your way`, rest: `${p.run ? `From ${stops[0]} to ${stops[1]}` : `Round ${stops.join(', ')}`}, beside your cargo in a hold of ${num(got.hold)} SCU. The better fit comes first.` })],
    foot: [() => card({ key: 'all along', title: 'All of them', parts: [list(view, rows, got.hold)] }), () => note({ sign: 'question', key: 'exact', words: `${EXACT} Until then nobody knows more than what stands here.` }), () => note({ sign: 'wallet', key: 'how', words: 'Left of it: the pay without the profit of the cargo that stays behind for it. Worked out for the most a job can bring.' }), without],
  };
}
