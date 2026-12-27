// Something for me now: one thing to do that fits the ship, the money, the ranks, the time and who comes along, and the next one at a press.
import { answer, block, buttons, card, empty, facts, link, main, minutes, pick, rows } from '../parts/index.mjs';
import { follow, inLine, toMap } from './shared-earn.mjs';
import { gives, howLong, looks, over, people, quiet, ready, toPage } from './shared-activities.mjs';

export const title = 'What can I do for fun?';
const picks = ({ tier, minutes: time, crew, risk, n }) => ({ ...(tier && { tier }), ...(+time && { minutes: +time }), ...(crew && { crew }), ...(+risk && { risk: +risk }), ...(+n && { n: +n }) });
export async function load(view) { const [d, on] = await Promise.all([view.call('activityNow', picks(view.params)), view.followed()]); return { ...d, on }; }
export const find = (text, view, { others }) => others.filter((a) => a.name.toLowerCase().includes(text.toLowerCase())).map((a) => ({ name: a.name, sign: 'star', line: a.does, address: toPage(a) }));

const TIMES = [30, 60, 120, 240]; const CREWS = [['alone', 'Alone'], ['friends', 'With friends']]; const DANGERS = [[2, 'Little danger'], [3, 'Some danger'], [4, 'A lot of danger'], [5, 'Any danger']];
/** What one can say about this evening. What was told Guide me counts until it is touched here. */
function choices(view, { by, tiers }) {
  const one = (name, about, all, value) => pick({ about, look: 'menu', key: name, value, rows: all.map(([v, words]) => ({ value: v, words })), onpick: (v) => view.set({ [name]: v, n: null }) }); const touched = ['tier', 'minutes', 'crew', 'risk'].some((k) => view.params[k]);
  return block({ title: 'What fits you?', key: 'choices', parts: [buttons([
    one('crew', 'Who comes along', CREWS, ['friends', 'either'].includes(by.crew) ? 'friends' : 'alone'), one('minutes', 'Time you have', [[null, 'Any time'], ...TIMES.map((m) => [m, minutes(m)]), ...(by.minutes && !TIMES.includes(by.minutes) ? [[by.minutes, minutes(by.minutes)]] : [])], by.minutes),
    one('risk', 'Danger you accept', by.risk === 1 ? [[1, 'Least danger'], ...DANGERS] : DANGERS, by.risk ?? 5), one('tier', 'How big', [[null, 'Any tier'], ...tiers.map((t) => [t.id, t.name])], by.tier),
  ]), touched && link({ words: 'Clear all filters', sign: 'close', key: 'untouched', go: () => view.set({ tier: null, minutes: null, crew: null, risk: null, n: null }) })] });
}

export function draw(view, d) {
  const { row: a, others, of, on, by } = d; const { params } = view; const own = () => choices(view, d);
  if (!a) return { scene: 'gate', head: [() => empty({ at: 'page', words: 'Nothing fits these choices', line: 'Allow more time or more danger, or bring a friend.', main: main({ words: 'See the top tier', go: ['activities', { tab: 'top' }] }) })], left: [own] };
  const is = ready(a, view); const tier = d.tiers.find((t) => t.id === a.tier).name; const look = looks(a); const time = howLong(a);
  const says = [{ sign: 'people', words: people(a) }, { sign: 'clock', words: time ? time[0].toUpperCase() + time.slice(1) : 'Nobody has said how long it takes' }, { sign: 'shield', words: a.riskName, tone: a.risk > 3 ? 'care' : null }];
  const next = { sign: 'again', words: 'Show me another', key: 'another', go: () => view.set({ n: ((+params.n || 0) + 1) % of }) };
  return {
    scene: look.scene, sticky: true,
    about: { about: 'this pick', title: 'How it picks', lines: ['What you have begun comes first, then what you can start right away, the higher tier first. Each day another one leads.', d.rule] },
    head: [() => answer({ by: [a.begun ? 'You have begun it' : 'Something for you now', tier], words: a.name, rest: a.does, lines: [gives(a)] }), () => facts(says, { across: inLine(says) })],
    left: [() => main({ words: 'Show me every step', sign: 'goal', go: toPage(a) }), () => buttons([toMap(a.map), over(view, a, on, follow), of > 1 && next]), () => facts([is]), own],
    right: [() => others.length > 0 && card({ title: 'Also for you now', key: 'others', parts: rows({ about: 'Also for you now', key: 'others', rows: others.slice(0, view.form === 'narrow' ? 4 : 6).map((o) => ({ id: o.id, name: o.name, sign: ready(o, view).sign, line: [o.does, gives(o)].filter(Boolean), go: toPage(o) })) }), link: { words: `All of the ${tier.toLowerCase()}`, sign: 'list', go: ['activities', { tab: a.tier }] } })],
    foot: [() => quiet(d.rule)],
  };
}
