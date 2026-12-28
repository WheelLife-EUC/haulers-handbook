// Hauling jobs that go the same way as a trade run or a trade loop: the short part on the page of the way itself, and the words that the full list uses as well. They say how much is known of where a job goes, and no more than that.
import { block, facts, link, note, num, plural, rough, rows, tag } from '../parts/index.mjs';
import { bad, jobAt, sum } from './shared-jobs.mjs';

const given = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && v !== false));
/** The jobs along a way: `call` is alongRun or alongLoop, `o` what the page counts the way with. The full list gets the same in its address. A page never waits in vain for them: without an answer it says nothing of them. */
export async function alongOf(view, call, key, o = {}) {
  const got = await view.call(call, key, o); const { guided, ...rest } = o; const way = call === 'alongRun' ? { tab: 'runs', run: key } : { tab: 'loops', loop: key };
  return { got, all: ['sell', given({ ...way, along: 1, ...rest, bought: o.bought ? 1 : null, everywhere: guided === false ? 1 : null })] };
}
/** What the address of the full list says of the way. */
export const asked = (p) => { const n = (x) => (Number(x) > 0 ? Number(x) : null); return { amount: n(p.amount), scu: n(p.scu), money: n(p.money), bought: !!p.bought, ...(p.everywhere && { guided: false }) }; };

const names = (list) => (list.length > 1 ? plural(list.length, 'place') : list[0]);
/** Where it goes, as far as anybody knows. */
export function goes(r) {
  const { takes: [a] = [], takes, brings, planet, some, last } = r; const later = last ? ', after you sell' : '';
  if (r.stays) return `All at ${a}${later}`;
  if (takes.length && brings.length) return `From ${names(takes)} to ${names(brings)}${later}`;
  if (takes.length) return `Starts at ${names(takes)}${later}, end not known yet`;
  if (brings.length) return `Ends at ${names(brings)}, start not known yet`;
  if (r.level === 'planet') return `${r.own ? 'Goes around' : 'On offer around'} ${planet}${later}`;
  if (r.level === 'some') return `${num(some.count)} of ${num(some.all)} versions go around ${planet}`;
  return r.leaves ? `From somewhere in ${r.systems.join(' or ')} to another star system` : `Somewhere in ${r.systems.join(' or ')}`;
}
export const cargo = ({ load: { min, max, boxes, most }, box }) => (max == null ? (boxes ? plural(boxes, 'box', 'boxes') : box ? `boxes up to ${num(box)} SCU, how many is not known` : 'cargo not known') : min !== max ? `${num(min)} to ${num(max)} SCU` : `${most ? 'up to ' : ''}${num(max)} SCU`);
/** What it costs of the trade goods. */
export const costs = ({ free, lost, up }) => (free == null ? null : free === 0 ? 'fits beside your cargo' : `leave ${up ? 'up to ' : ''}${num(free)} SCU free, ${up ? 'up to ' : ''}${rough(lost)} less profit`);
export const TIGHT = 'may be too much for your ship';
export const unsure = (r) => r.can === 'ask';
export const EXACT = 'The game shows the exact places when you accept a job.';

const pays = (r) => r.adds == null || r.adds > 0;
/** The few that stand on the page of the way: those that can be taken, and that leave something after the lost cargo. Only without such a one those of which the helper cannot tell. */
export const best = ({ rows: all }, most) => { const good = all.filter((r) => pays(r) && r.net > 0); const sure = good.filter((r) => !unsure(r)); return (sure.length ? sure : good).slice(0, most); };
const on = (t) => `Your job \u201c${t.title}\u201d also leads to ${t.place}.`;

/** The short part. Nothing at all where no job goes along. A page that is `full`, or has one column, would fold it away: there it is one line that stays and leads to the list. */
export function along(view, { got, all }, { most = 1, full = view.form === 'narrow' } = {}) {
  const few = best(got, most); const { tracked: t } = got; if (!few.length && !t) return null;
  if (full && got.rows.length) return note({ sign: 'job', key: 'along', words: link({ words: `${plural(got.rows.length, 'job')} this way`, key: 'all along', go: all }) });
  return block({ title: 'Jobs that go the same way', key: 'along', parts: [
    t && facts([{ sign: 'job', words: on(t), go: ['jobs', { tab: 'job', byGame: true }] }], { key: 'tracked' }),
    few.length > 0 && rows({ about: 'Jobs that go the same way', key: 'along jobs', rows: few.map((r) => ({ id: r.uuid, go: jobAt(r.uuid), name: r.title, sign: 'job', ...(r.level !== 'both' && { hint: EXACT }), marks: [unsure(r) && tag('Not known yet', { sign: 'question' }), bad(r)].filter(Boolean), line: [r.from, cargo(r), goes(r).replace(/^./, (c) => c.toLowerCase()), r.load.max > got.hold ? TIGHT : costs(r)].filter(Boolean).join(', '), number: sum(r), unit: 'aUEC' })) }),
  ].filter(Boolean), link: got.rows.length > few.length ? { words: `All ${num(got.rows.length)} jobs`, sign: 'list', key: 'all along', go: all } : null });
}
