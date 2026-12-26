// One blueprint: should I make it myself, and what do I need? Left the answer with its button, right what goes in and what each material decides, and which job gives the plan. The steps come on a press, taking one apart and the numbers stand behind one line each.
import { a, age, and, answer, buttons, card, compare, empty, few, fold, h, howOld, kept, links, main, minutes, note, num, plural, recipe, rows, start, steps, tag, thingOf, toggle } from '../parts/index.mjs';
import { about, again, another, answerOf, crateOf, gives, jobPage, looking, materials, onlyHere, open, rival, runs, soon, span, spot, stranger, sums, trade, wanted, weigh } from './shared-make.mjs';
import { NUMBERS, SLOT_OF, written } from './shared-ships.mjs';

export const title = 'Should I make it myself, and what do I need?';
export const lists = ['blueprints', 'cargo', 'gear'];

export async function load(view) {
  const { id } = view.params; const b = await view.call('blueprint', id); if (!b) return { gone: true };
  const [m, goals, craft, more, tools] = await Promise.all([weigh(view, id), view.call('goals'), view.call('coachAnswer', 'craft-item'), soon(view, id, () => view.call('blueprintMore', id)), view.call('tools')]);
  const front = m.first?.job?.uuid; const all = more?.missions ?? []; const jobs = [...all.filter((j) => j.uuid && j.uuid === front), ...all.filter((j) => !j.uuid || j.uuid !== front)];
  const many = view.params.jobs ? jobs.length : FRONT; const known = await Promise.all(jobs.slice(0, many).map((j) => (j.uuid ? view.call('mission', j.uuid) : null))); // one list of 40 jobs is looked up when somebody opens it
  const told = (j, k) => ({ ...j, minutes: k?.minutes ?? null, net: k?.net ?? null, rough: !!k?.rough, systems: k?.systems ?? [], way: k?.way ?? null, illegal: !!j.illegal, needs: wanted(k?.check), rank: k?.check?.missRank ?? null, calm: k?.hard?.some((x) => x.text === 'No fighting to expect') ?? false });
  const byHand = (m?.missing ?? []).some((i) => i.ore?.methods?.[0] === 'By hand'); const tool = byHand ? (tools?.rows ?? []).find((r) => r.task === 'Mine by hand') : null;
  return { b, m, more, jobs: jobs.map((j, i) => told(j, known[i])), tool: tool && !tool.owned ? { tool: tool.tool, head: tool.head, cost: tool.cost, top: tool.top } : null, news: !b.owned && !b.isDefault && (view.guided || !(await view.call('blueprints', { show: 'owned', limit: Infinity })).rows.some((r) => !r.isDefault)), key: craft?.keys[0]?.keys ?? null, goal: goals.own.find((g) => g.from?.screen === 'blueprints' && g.from.id === id)?.id ?? null };
}
const FRONT = 1; // the job to take first; the others stand behind "Show 2 more"

export function draw(view, d) {
  if (d.gone) return { scene: 'workshop', left: [() => empty({ at: 'column', words: 'That blueprint is no longer in the data', main: main({ words: 'Back to the list', sign: 'left', go: ['blueprints', { show: 'all' }] }) })] };
  const { b, m } = d; const both = sums(m, { why: false }); const says = answerOf(m, { sum: !!both, money: view.me.money });
  const how = kept('how', view.guided && !['buy', 'nojob', 'better', 'fitted', 'machine', 'get'].includes(m.answer)); // Guide me leads nobody through making what a shop has for less
  const turn = () => { how.value = !how.value; view.redraw(); if (how.value) shown(); };
  const next = m.answer !== 'now' ? says.main : how.value ? b.seconds && { words: 'Start the clock', sign: 'clock', go: () => tick(view, b) } : { words: 'See how to make it', sign: 'blueprint', go: turn };
  return {
    scene: SLOT_OF[b.what] ? 'space' : 'workshop', // the card of the materials would cover the ship of the hangar
    thing: { id: b.entryId, kind: 'item', name: b.name },
    left: [
      () => answer({ at: 'column', over: about(m, { tags: b.isNew ? [tag('new', { tone: 'new' })] : [] }), ...says }),
      () => next && main(next),
      () => d.news && h('p.quiet', 'A blueprint is a plan for building it yourself. You keep it.'),
      () => buttons([{ words: 'How to make it', sign: 'list', pressed: how.value, key: 'how', go: turn }]),
      () => b.isDefault && note({ sign: 'check', tone: 'good', words: 'Everyone starts with this one.' }),
      () => buttons([!b.isDefault && toggle({ look: 'tick', words: 'I have the blueprint', on: b.owned, onturn: (on) => have(view, b, on) }), toggle({ look: 'tick', words: 'I have a fabricator', on: !!m.fabricator.have, onturn: (on) => view.call('setFabricator', on) })].filter(Boolean)),
      () => !how.value && both,
      () => stranger(view),
      () => looking(m.waits),
      () => onlyHere(view, m.guided),
      () => links([d.goal ? { words: 'On your goals', sign: 'goal', key: 'goal', go: ['progress', { tab: 'goal', id: d.goal }] } : { words: 'Add to goals', sign: 'goal', key: 'goal', go: () => aim(view, b) }, b.entryId && next?.go?.[0] !== 'gear' && { words: 'Prices and numbers', sign: 'right', go: ['gear', { id: b.entryId }] }].filter(Boolean)),
    ],
    right: how.value ? [() => answer({ at: 'scene', key: 'how it is made', words: 'How to make it' }), () => way(view, d)]
      : [() => answer({ at: 'scene', words: b.ingredients.length ? `Made from ${plural(b.ingredients.length, 'material')}` : 'No materials are listed for it', lines: [`in ${span(b)}`] }), () => b.ingredients.length > 0 && tree(view, d)],
    cards: [() => !how.value && source(view, d)],
    foot: [() => { const folds = [how.value && b.ingredients.length > 0 && fold({ words: 'What goes in, and what it decides', key: 'tree', look: 'head' }, () => tree(view, d)), numbers(d, view.form === 'tall' && !how.value && d.jobs.length < 2), apart(d)].filter(Boolean); return folds.length > 0 && h('div', folds); }],
  };
}
/** In a small window the steps stand under everything else, so a press on them has to bring them into sight. */
function shown() { requestAnimationFrame(() => { const el = document.querySelector('[data-key="how it is made"]'); const at = el?.getBoundingClientRect(); if (at && (at.top < 0 || at.top > innerHeight - 160)) (el.querySelector('li') ?? el).scrollIntoView({ block: 'center' }); }); } // the head of the window lies over its upper edge
/** The tick for good, with the way back. */
async function have(view, { uuid, name }, on) {
  await view.call('setOwned', uuid, on);
  view.toast(on ? `The ${name} is on your list.` : `The ${name} is off your list.`, { undo: () => view.call('setOwned', uuid, !on) });
}
async function aim(view, b) {
  const made = await view.call('addGoalFrom', 'blueprint', b.uuid);
  view.toast('It is on your goals.', { button: { words: 'Open it', go: ['progress', { tab: 'goal', id: made?.id ?? null }] } });
}

// --- What goes in, and what it decides ---
/** What a number of the wiki means. */
const DECIDES = { Integrity: 'strength', 'Impact Force': 'damage', 'Fire Rate': 'rate of fire', 'Recoil Smoothness': 'smooth recoil', 'Recoil Handling': 'control', 'Recoil Kick': 'recoil', 'Quantum Speed': 'jump speed', 'Quantum Fuel Burn': 'fuel use', 'Full Strength Dist.': 'reach at full force', 'Max. Distance': 'reach', 'Max. Volume': 'volume', 'Beam Force': 'beam force', 'Damage Mitigation': 'protection', 'Max Temp': 'heat it stands', 'Min Temp': 'cold it stands' };
/** Three numbers for one recoil, two for one reach: what moves alike with the one a player speaks of says nothing new. */
const ALIKE = { 'Recoil Smoothness': 'Recoil Kick', 'Recoil Handling': 'Recoil Kick', 'Full Strength Dist.': 'Max. Distance' };
const size = (e) => String(e.points.map(([at, n]) => [at, Math.abs(n)]));
const nameOf = ({ label }) => DECIDES[label] ?? label.toLowerCase();
const effects = (part) => part.effects.filter((e) => e.points.some(([, n]) => n) && !part.effects.some((x) => x.label === ALIKE[e.label] && size(x) === size(e))).map((e) => ({ name: nameOf(e), points: e.points, better: e.better }));
/** How many percent a number changes with material of this quality, out of the points the wiki has written down. */
function effectAt({ points }, value) {
  if (!points.length) return 0;
  if (value <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) { const [[from, low], [to, high]] = [points[i - 1], points[i]]; if (value <= to) return Math.round((low + (to === from ? 0 : ((value - from) / (to - from)) * (high - low))) * 10) / 10; }
  return points.at(-1)[1];
}
const LIKE = 500; // what shops sell
/** What material of this quality does to the whole thing, in one sentence. How two parts add up on one number is written down nowhere, so it is said for each of them. `names` are the numbers that stand at the parts. */
function whole(parts, names, value) {
  const how = (n) => `${num(Math.abs(n))}% ${n > 0 ? 'better' : 'worse'}`;
  const moved = names.map((name) => ({ name, by: parts.flatMap((p) => p.effects.filter((e) => nameOf(e) === name).map((e) => ({ part: p.name, n: effectAt(e, value) * (e.better === 'low' ? -1 : 1) }))).filter((e) => e.n) })).filter((x) => x.by.length);
  const told = ({ by }) => (new Set(by.map((e) => e.n)).size > 1 ? and(by.map((e) => `${how(e.n)} from the ${e.part.toLowerCase()}`)) : `${how(by[0].n)}${by.length > 1 ? ` from each of ${few(by.length)} parts` : ''}`);
  return start([...Map.groupBy(moved, told)].sort(([, x], [, y]) => x[0].by.length - y[0].by.length).map(([says, list]) => `${and(list.map((x) => x.name))} ${says}`).join(', '));
}

function tree(view, { b, m, more }) {
  const parts = more?.parts ?? []; const known = new Map(materials(m).map((i) => [i.name, i])); const takes = new Set(m.opts.map((o) => o.takes));
  const leaf = ({ material, ...rest }) => { const i = known.get(material); return { id: material, material, amount: i?.amount, box: i?.box, pieces: i?.pieces, from: i && [i.from, i.age && ['\u00a0\u2060', age(i.age, { look: 'dot', how: 'row' })]], go: i?.go, ...rest, or: [i?.far, rest.or].filter(Boolean).join(', ') || null }; };
  const list = parts.length ? parts.map((p) => {
    const [one, ...others] = [...p.options].sort((x, y) => takes.has(y.name) - takes.has(x.name)); const lowest = Math.max(0, ...p.options.map((o) => o.minQuality ?? 0));
    return leaf({ material: one.name, or: others.length > 0 && `or ${and(others.map((o) => `${num(o.scu ?? o.count)} ${o.name}`), { word: 'or' })}`, lowest, least: lowest > 0 && `quality ${num(lowest)} or better`, part: p.count > 1 ? `${num(p.count)} ${p.name}` : p.name, effects: effects(p) });
  }) : [...known.keys()].map((name) => leaf({ material: name }));
  const moving = list.flatMap((r) => r.effects ?? []); const least = Math.max(0, ...list.map((r) => r.lowest ?? 0)); const most = Math.max(0, ...moving.map((e) => Math.abs(effectAt(e, 1000))));
  const names = [...new Set(moving.map((e) => e.name))];
  return recipe({ title: null, empty: null, rows: list, thing: { name: b.name, picture: thingOf({ what: b.what, name: b.name }) }, slider: moving.length > 0 ? { value: Math.max(LIKE, least), least, ends: ['weaker', 'like from a shop', `up to ${num(most)}% better`], says: (value) => whole(parts, names, value), each: true } : null,
    says: !more ? h('p.quiet', { role: 'status' }, 'Looking up the parts and the jobs. That takes a few seconds.') : more.error ? note({ sign: 'warn', words: more.error === 'offline' ? 'No internet, so what the quality changes is missing.' : 'What the quality changes could not be looked up: Star Citizen Wiki.', buttons: [{ words: 'Try again', go: () => view.again() }] }) : parts.length > 0 && !moving.length ? least ? 'Better than that changes nothing.' : 'Quality changes nothing here.' : null });
}

// --- Where the blueprint comes from ---
const CAN = { yes: 'check', likely: 'half', ask: 'question', no: 'close' };
const RANKS = { words: 'Tell my ranks', go: ['progress', { tab: 'you', read: true }] };
const pay = (j) => (j.net > 0 ? `${j.rough ? '~' : ''}${num(j.net)}` : null);
const tries = (j) => (j.once && runs(j) > 1 && !(j.again > 0) && !(j.copies > 1) ? 'one try' : runs(j) > 1 && !again(j) ? `about ${few(runs(j))} runs` : null);
function source(view, { b, m, more, jobs }) {
  if (b.owned || b.isDefault || !more || (!jobs.length && ['get', 'nojob'].includes(m.answer))) return null; // the answer beside it says already that no job is known
  if (!jobs.length) return card({ title: 'The blueprint comes from', line: b.missionCount ? `${start(plural(b.missionCount, 'job'))} give it, but the list of them is not there yet.` : 'No job is listed for it, and nobody has written down where it comes from. Check in the game before you go looking.' });
  const home = view.me.place?.system ?? null; const most = FRONT; const shut = !view.params.jobs && jobs.length > most;
  return card({ link: unranked(jobs[0]) ? { ...RANKS, sign: 'rank' } : null, title: jobs.length > 1 ? `The blueprint comes from ${plural(jobs.length, jobs.every(trade) ? 'trade' : 'job')}` : 'The blueprint comes from', parts: [rows({ about: 'Jobs that give it', key: 'jobs', first: view.params.jobs ? 12 : most, more: !shut, rows: (shut ? jobs.slice(0, most) : jobs).map((j) => ({
    id: j.uuid ?? j.title, name: j.title, sign: CAN[j.can] ?? 'question', marks: j.illegal ? [tag('Illegal', { tone: 'bad' })] : [], number: gives(j), age: tries(j) ? h('span.quiet', tries(j)) : null, go: jobPage(j),
    line: [j.from, j.systems.length > 0 && [j.systems.join(' or '), home && !j.systems.includes(home) && j.way?.jumps ? `, ${j.way.jumps === 1 ? 'one jump' : `${num(j.way.jumps)} jumps`} away` : ''], j.minutes && minutes(j.minutes), pay(j) && `pays ${pay(j)}`, open(j)].filter(Boolean) })) }),
    shut && buttons([{ words: `Show ${num(jobs.length - most)} more`, sign: 'arrowdown', key: 'more jobs', go: () => view.set({ jobs: 1 }) }]), another(jobs[0])].filter(Boolean) });
}

// --- How to make it ---
/** What has to be true before the job can be taken: a rank nobody has told, or one that is still missing. */
const unranked = (job) => job.can === 'ask' && (!job.miss || /\brank\b/.test(job.miss) || !!job.rank);
const before = (job) => (unranked(job) ? { title: 'Tell the helper your ranks', line: `${start(open(job))}.`, button: RANKS }
  : job.can === 'ask' ? { title: 'Check first if you can take the job', line: job.needs.length ? `It asks for ${and(job.needs)}.` : `${start(open(job))}.` }
  : job.can === 'no' ? { title: job.rank ? `Get ${job.rank.name} with ${job.rank.faction}` : 'Get what the job asks for', line: `${job.rank?.more ? `${num(job.rank.more)} points to go. ` : ''}${job.needs.length > 1 || !job.rank ? `${open(job)}.` : ''}`.trim() || null, button: job.rank ? { words: 'Show me that rank', go: ['progress', { tab: 'rank', id: job.rank.id }] } : job.uuid && { words: 'Open the job', go: jobPage(job) } } : null);
function way(view, d) {
  const { b, m, jobs, key, more, tool } = d; const [job] = jobs; const done = b.owned || b.isDefault; const n = job && runs(job); let handy = tool;
  const least = new Map(); for (const p of more?.parts ?? []) for (const o of p.options) if (o.minQuality > 0) least.set(o.name, Math.max(o.minQuality, least.get(o.name) ?? 0));
  const good = (name, bought) => (least.has(name) ? ` It needs quality ${num(least.get(name))} or better.${bought ? ' The helper does not know what quality shops sell.' : ''}` : '');
  const list = [
    !done && job && before(job),
    done ? { title: 'You have the blueprint', state: 'done' } : job && { title: trade(job) ? `Do the trade "${job.title}" with Wikelo` : `Take the job "${job.title}"`, line: `${start([job.illegal && 'illegal', job.minutes && minutes(job.minutes), pay(job) && `pays ${pay(job)} aUEC`, job.systems.length > 0 && `in ${job.systems.join(' or ')}`, job.calm && 'no fighting to expect'].filter(Boolean).join(', ') || `From ${job.from}`)}.`, button: job.uuid && { words: trade(job) ? 'Open the trade' : 'Open the job', go: jobPage(job) } },
    !done && !job && { title: 'Get the blueprint', line: 'Nobody knows which job gives it. Check in the game before you buy anything.' },
    !done && job && { title: 'Finish it and watch for the message "Received Blueprint"', line: n > 1 ? `It gives one of ${few(job.of)}. ${again(job)}` : null },
    ...m.buy.map((i) => ({ title: `Buy ${i.scu == null ? i.count : i.load > i.box ? `${num(i.load / i.box)} boxes of ${num(i.box)} SCU` : `a box of ${num(i.box)} SCU`} ${i.name}`, line: h('span', `${start(spot(i.offer))}, for ${num(i.cost)}, `, age(i.offer, { more: null }), `.${i.lasts > 1 ? ` It lasts for ${num(i.lasts)}.` : ''}${good(i.name, true)}`), button: { words: i.offer.here ? 'Show the shop' : 'Show the way', go: ['way', { place: i.offer.place, system: i.offer.system, buy: { id: i.entryId, count: i.load ?? i.count } }] } })),
    ...m.missing.flatMap((x) => { const [i] = materials({ buy: [], own: [], missing: [x] }); const hand = handy && x.ore?.methods?.[0] === 'By hand' ? handy : null; if (hand) handy = null;
      return [hand && { title: `Get a Multi-Tool with ${/^[aeiou]/i.test(hand.head) ? 'an' : 'a'} ${hand.head}`, line: h('span', `It mines by hand. ${num(hand.cost)} aUEC ${spot(hand.top)}, `, age(hand.top.oldest), '.'), button: { words: hand.top.here ? 'Show the shop' : 'Show the way', go: ['gear', { tab: 'tools' }] } },
        { title: `Get ${i.amount.replace(' pieces', '').replace(' piece', '')} ${i.name}`, line: `${start(i.from.replace(/^no shop, /, ''))}. No shop sells it.${good(i.name)}`, button: i.go && (x.ore ? x.ore.go && { words: 'See where', go: i.go } : ['find', 'job', 'trade', 'chance'].includes(x.get?.how) ? { words: 'See where', go: i.go } : { words: 'What is known about it', go: i.go }) }]; }),
    ...m.own.map((i) => ({ title: `Take ${i.scu != null ? `${num(i.scu)} SCU of` : num(i.count)} your ${i.name} along`, line: `It lies in ${i.at[0]?.place}.${good(i.name)}` })),
    !m.fabricator.have && m.fabricator.offer && { title: 'Buy a fabricator for your hangar', line: h('span', `${num(m.fabricator.offer.price)} ${spot(m.fabricator.offer)}, `, age(m.fabricator.offer), '.'), button: { words: m.fabricator.offer.here ? 'Show the shop' : 'Show the way', go: ['way', { place: m.fabricator.offer.place, system: m.fabricator.offer.system, buy: { id: m.fabricator.id, count: 1 } }] } },
    { title: 'Put everything into local storage where your fabricator stands' },
    { title: `Press [${key ?? 'F'}] at the fabricator and open Blueprints`, line: `Choose the ${b.name}, then press "Auto Fill".` },
    { title: 'Start it', line: `It takes ${span(b)}.`, button: b.seconds && { words: 'Start the clock', go: () => tick(view, b) } },
  ].flat().filter(Boolean);
  const now = list.findIndex((s) => s.state !== 'done'); list[now] = { ...list[now], state: 'now' };
  return card({ key: 'how', parts: steps({ about: `How to make ${a(b.name)}`, rows: list, later: view.guided ? 2 : 3 }), link: { words: 'More about fabricators', sign: 'help', go: ['help', { tab: 'answer', id: 'craft-item' }] } });
}
async function tick(view, b) {
  await view.call('addTimer', `${b.name} is ready`, b.seconds / 60, true); view.toast(`The helper tells you when the ${b.name} is ready.`, { button: { words: 'Open timers', go: ['progress', { tab: 'timers' }] } });
}

// --- One line each: the numbers, taking one apart ---
function numbers({ b, m }, wide) {
  const other = m.than?.id === rival(m)?.id ? m.than : null; const sells = b.item?.sell; const grade = b.item?.grade; if (!b.stats.length && !sells && !grade) return null;
  const mine = m.fitted && m.fitted.id !== b.entryId && m.fitted.id !== other?.id ? m.fitted : null; const inShip = (key) => mine.numbers.find((x) => x.key === key)?.value ?? null;
  const rowOf = (s) => { // a number that says nothing by itself (fuel, 0.0061) is held against the one that takes the most
    const all = [s.value, other && (other.numbers.find((x) => x.key === s.key)?.other ?? null), mine && inShip(s.key)].filter((_, i) => i === 0 || (i === 1 ? other : mine)); const top = Math.max(...all.map((v) => v ?? 0)); const small = s.better === 'low' && !s.unit?.trim() && top > 0 && top < 1;
    return small && all.length < 2 ? null : { name: NUMBERS[s.key]?.name ?? s.label, says: NUMBERS[s.key]?.what, less: s.better === 'low', cells: all.map((v) => (v == null ? {} : { value: v, words: !small ? written({ ...s, value: v }) : v === top ? 'the most' : `${num(Math.round((1 - v / top) * 100))}% less` })) };
  };
  const body = () => [
    b.stats.length > 0 && compare({ about: `${b.name} in numbers`, heads: [{ name: b.name }, other && { name: other.name, sub: other.id === m.fitted?.id ? 'In your ship' : 'In the shop' }, mine && { name: mine.name, sub: 'In your ship' }].filter(Boolean), rows: b.stats.map(rowOf).filter(Boolean) }),
    grade && h('p', `It is grade ${grade}. Grades go from A, the best, to D.`),
    sells && h('p', `Shops pay up to ${num(sells.price)} aUEC for one, ${spot(sells)}, ${howOld(sells.updatedAt).replace(/, old$/, ' old')}.`)];
  return fold({ words: 'What it can do', key: 'numbers', look: 'head', open: wide }, body);
}
function apart({ more }) {
  const { back } = more ?? {}; if (!back) return null;
  return fold({ words: 'Taking one apart', key: 'apart', look: 'head' }, () => [
    h('p', `A fabricator can take one apart in ${back.seconds ?? 'a moment'}. You get back ${back.share === 0.5 ? 'half' : `${num(Math.round(back.share * 100))}%`}: ${and(back.items.map((i) => `${num(i.scu)} SCU ${i.name}`))}.`),
    links([{ words: 'How do I take things apart?', sign: 'help', go: ['help', { tab: 'answer', id: 'take-things-apart' }] }])]);
}

/** For the one search field: the materials and the jobs of this page. */
export function find(text, view, d) {
  if (d.gone) return null;
  const word = text.toLowerCase(); const is = (name) => name.toLowerCase().includes(word);
  return [...materials(d.m).filter((i) => is(i.name) && i.go).map((i) => ({ name: i.name, sign: 'crate', line: i.from, address: i.go })), ...d.jobs.filter((j) => is(j.title) && j.uuid).map((j) => ({ name: j.title, sign: 'job', line: `gives ${gives(j)}`, address: jobPage(j) }))];
}
