// Blueprints. Without a filter in the address: what is worth making myself, held against the shop, and what making takes. With one: every blueprint that fits it, and beside the list the answer to the marked one.
import { a, age, and, answer, block, buttons, card, doing, empty, few, fold, h, kept, link, main, note, num, oldest, pick, plural, rows, start, steps, tabs, tag, thingOf, tiles, toggle, UNKNOWN } from '../parts/index.mjs';
import { about, another, answerOf, first, fitted, free, gives, goesIn, jobPage, kind, looking, onlyHere, pair, runs, sized, span, stranger, sums, weigh } from './shared-make.mjs';
import { SLOT_OF } from './shared-ships.mjs';

const FILTERS = ['show', 'q', 'type', 'material', 'sort'];
const listed = ({ params }) => FILTERS.some((name) => params[name] != null);
const show = (more) => ['blueprints', more];
export const title = (d) => (d.rows ? 'Which blueprints are there?' : 'What is worth making myself?');
export const lists = ['blueprints', 'cargo', 'gear'];

export async function load(view) {
  const boot = await view.call('boot'); const patch = boot.versions.game?.replace(/(\.\d+)\.0$/, '$1');
  if (listed(view)) {
    const { q = '', type = '', material = '', at } = view.params; const seen = view.params.show in VIEWS || view.params.show in REST ? view.params.show : 'all'; const sort = view.params.sort in ORDER ? view.params.sort : 'worth';
    const [got, you] = await Promise.all([view.call('blueprints', { show: seen, q, type, material, sort, grouped: true, limit: Infinity }), view.call('you')]); const { ship } = got; const list = ordered(inTurn(got), got.rows, sort);
    const here = list.rows.find((r) => r.uuid === at); const away = at && !here ? await weigh(view, at) : null; // ticked a moment ago, and this is the list of those one still needs: its answer stays beside the list
    const marked = here ?? (away ? { uuid: at, name: away.name, owned: away.owned } : opening(list, { ship, own: q || type || material }));
    const m = away ?? (marked && await weigh(view, marked.uuid));
    return { ...got, ...list, patch, seen, sort, ship, ranks: you?.ranks?.known ?? null, marked, m, bench: (m ?? (seen === 'worth' && got.rows.length ? await view.call('makeOrBuy', got.rows[0].uuid) : null))?.fabricator ?? null };
  }
  return { ...await fitted(view, () => view.call('worthMaking', free(view))), patch };
}

export const draw = (view, d) => (d.rows ? all(view, d) : beginning(view, d));

// --- What is worth making ---
function beginning(view, d) {
  const { best, pays, doors } = d; const { money } = view.me; const said = best && !best.start ? answerOf(best, { name: true, brief: true, money }) : null; const makes = best && `The best you could make is ${a(best.name)}, ${kind(best)}.`;
  const buy = !pays && ['better', 'buy', 'machine', 'nojob'].includes(best?.answer) && said; const better = buy && best.answer === 'better';
  return {
    scene: 'workshop', low: !pays, // the steps of making need the whole height
    head: [() => (pays ? answer({ over: best.owned ? (best.first ? 'You have the blueprint' : 'You have all it takes') : 'Cheaper to make than to buy', words: `Make ${a(best.name)} for ${num(best.make)} instead of ${num(best.shop.price)} aUEC`, rest: best.machine ? `plus ${num(best.machine)} once for a fabricator` : null, lines: [useful(best, view.me.ship && !view.me.ship.id), ...said.notes] })
      : best?.start ? answer({ words: 'Buying is better for you now', lines: [`You start with ${plural(doors.owned, 'blueprint')}, plans for making things.`] })
        : best ? answer({ over: better ? 'Buying is better for you now' : null, words: better ? `Buy ${a(best.better.name)}` : 'Buying is better for you now', rest: better ? `It ${pair(best.than?.id === best.better.id ? best.than.numbers : []).better[0] ?? 'is as good'} than the ${best.name}`.replace('is as good than', 'is as good as') : null, lines: [better ? `The ${best.name}, ${kind(best)}, is the best you could make.` : makes, ...(said.notes ?? [])] })
          : answer({ words: 'Nothing saves money now', lines: ['No job you can take gives a blueprint that saves money. Making still helps with things no shop sells.'] }))],
    left: [
      () => (pays ? main(first(best) ?? { words: 'See how to make it', sign: 'blueprint', go: show({ id: best.uuid }) }) : best?.start ? main({ words: `See your ${plural(doors.owned, 'blueprint')}`, sign: 'blueprint', go: show({ show: 'owned' }) }) : main(buy ? buy.main : { words: 'See what no shop sells', sign: 'blueprint', go: show({ show: 'nosale' }) })),
      () => best && buttons([{ words: `Open the ${best.name}`, go: show({ id: best.uuid }) }]),
      () => sums(best),
      () => stranger(view),
      () => looking(d.waits),
      () => onlyHere(view, d.guided),
      () => view.need({ ship: 'to say what is worth making' }),
      () => best && !(pays && view.me.ship && !view.me.ship.id) && goesIn(best), // the steps beside it name them too, and here the note on the ship needs the room
    ],
    cards: [() => (pays ? made(view, best) : takes(view, best)), () => look(view, doors, d.patch)],
  };
}
/** What the thing is good for: beside the part that sits in the ship now, else only what it is. */
function useful(best, away) { // away: the player sits in another ship now, so what is in this one is not beside it
  const [one] = best.inShip && !away ? pair(best.inShip.numbers).better : [];
  return `${start(kind(best))}${best.fits && best.ship ? ` for your ${best.ship.name}` : ''}.${one ? ` It ${one} than the ${best.inShip.name} in it.` : ''}`;
}
const dated = (x) => age(x, { look: 'dot', how: 'row' });
/** The three things it takes, with what they cost for the best thing there is to make. In the wide window the card is narrow: there each of them is one line. */
function takes(view, best) {
  const job = best?.first?.job; const n = job && runs(job); const f = best?.fabricator; const wide = view.form === 'wide' && best;
  const plan = job ? { over: 'A job gives', number: gives(job), name: n > 1 ? `about ${few(n)} runs` : 'one run', go: jobPage(job) } : { over: 'The blueprint', number: 'Yours', name: best?.start ? 'from the start' : 'you keep it', go: best && show({ id: best.uuid }) };
  return card({ title: 'What making takes', size: 'm', facts: wide ? null : [{ sign: 'blueprint', words: 'A blueprint, the plan. You keep it.' }, { sign: 'crate', words: 'Materials, in whole boxes.' }, { sign: 'refinery', words: 'A fabricator, the machine. You buy it once.' }],
    parts: [wide && rows({ about: 'What making takes', key: 'takes', rows: [
      { id: 'plan', picture: doing('blueprint'), name: 'A blueprint, the plan', line: job ? ['You keep it', `a job gives it, ${plan.name}`] : 'You keep it', number: plan.number, go: plan.go },
      { id: 'materials', picture: 'box8', name: 'Materials, in whole boxes', line: `for ${a(best.name)}`, number: num(best.make), age: dated(best.old), go: show({ id: best.uuid }) },
      { id: 'machine', picture: 'fabricator', name: 'A fabricator, the machine', line: 'You buy it once', number: f.have ? 'Yours' : num(f.offer?.price), age: f.have ? null : dated(f.offer), go: ['gear', { id: f.id }] }] }),
    toggle({ words: wide ? 'I have a fabricator' : 'I have one', on: !!f?.have, onturn: (on) => view.call('setFabricator', on) }), job && another(job)].filter(Boolean),
    side: best && !wide && tiles([{ picture: doing('blueprint'), ...plan }, { picture: 'box8', over: 'Materials', number: num(best.make), name: `for ${a(best.name)}`, line: dated(best.old), go: show({ id: best.uuid }) },
      { picture: 'fabricator', over: 'A fabricator', number: f.have ? 'Yours' : num(f.offer?.price), name: f.have ? 'you have it' : 'only once', line: f.have ? null : dated(f.offer), go: ['gear', { id: f.id }] }], { look: 'counts', across: 3 }) });
}
/** What has to be done, each step with its drawing: side by side with the words, in the narrow card of the wide window one below the other. The page of the blueprint has them with every detail. */
function made(view, best) {
  const { first: f, buy, own, fabricator } = best; const job = f?.what === 'blueprint' ? f.job : null; const n = job && runs(job);
  const wide = view.form === 'wide';
  const all = steps({ about: 'How to make it', look: wide ? 'list' : 'drawn', rows: [
    job && { title: 'Get the blueprint', line: `${job.from ?? 'A job'} gives ${gives(job)}${n > 1 ? `: about ${few(n)} runs` : ''}`, draw: 'blueprint' },
    buy.length && { title: `Buy ${and(buy.map((i) => i.name))}`, line: h('span', `whole boxes, ${num(best.make)}, `, age(best.old)), draw: 'terminal' },
    own.length && { title: `Fetch your ${and(own.map((i) => i.name))}`, line: `from ${and([...new Set(own.map((i) => i.at[0]?.place).filter(Boolean))])}`, draw: 'up' },
    !fabricator.have && { title: 'Buy a fabricator', line: h('span', `${num(fabricator.offer?.price)} once, `, age(fabricator.offer)), draw: 'locker' },
    { title: 'Make it', line: `${span(best)}${wide ? ' in your fabricator' : ''}`, draw: 'wait' },
  ].filter(Boolean) });
  return card({ title: 'How to make it', size: 'l', facts: [{ sign: 'blueprint', words: 'A blueprint, the plan. You keep it.' }, !wide && { sign: 'refinery', words: 'A fabricator, the machine.' }].filter(Boolean), parts: [wide && all, toggle({ words: wide ? 'I have a fabricator' : 'I have one', on: !!fabricator.have, onturn: (on) => view.call('setFabricator', on) }), job && another(job)].filter(Boolean), side: wide ? null : all });
}
/** The doors to the list, each with how many stand behind it: tiles where three stand side by side, in the wide window one line each. */
function look(view, doors, patch) {
  const jobs = !view.missing('patch'); // which job gives what stands in the file of the patch
  const all = [
    { picture: 'wallet', number: doors.worth, name: 'cheaper to make', go: show({ show: 'worth' }) }, jobs && { picture: 'job', number: doors.open, name: 'you can get', go: show({ show: 'open' }) }, { picture: doing('blueprint'), number: doors.owned, name: 'you have', go: show({ show: 'owned' }) },
    jobs && { picture: 'gun', number: doors.new, name: `new in ${patch}`, go: show({ show: 'new' }) }, { picture: 'relic', number: doors.nosale, name: 'not in shops', go: show({ show: 'nosale' }) }, doors.material && { picture: 'box8', number: doors.material.count, name: `with my ${doors.material.name}`, go: show({ material: doors.material.key }) },
  ].filter(Boolean);
  return card({ title: `Look through all ${plural(doors.all, 'blueprint')}`, go: show({ show: 'all' }), size: 's', parts: view.form === 'wide' ? rows({ look: 'one', about: 'Doors to the list', key: 'doors', first: all.length, rows: all.map((x) => ({ ...x, id: x.name, name: start(x.name) })) }) : tiles(all, { across: 3 }) });
}

// --- The list ---
const VIEWS = { worth: 'Cheaper to make', open: 'You can get', owned: 'You have', all: 'All' };
const REST = { all: 'All of them', new: 'New in', nosale: 'Not in shops', jobs: 'From a known job', default: 'Everyone has it', missing: 'The ones I still need' };
const ORDER = { worth: 'Saves most first', name: 'By name', time: 'Quickest to make first', jobs: 'Most jobs give it first' };
const FIRST = 5; // rows in sight, over all groups, before their buttons
const ENOUGH = 4; // as soon as so many rows stand there, the groups below are one line each
const MORE = 4; // so many more of one group in the tall window, which has the room for them
const FAR = ['ask', 'no', 'nojob']; // what the player cannot have today is shut, unless it is all there is
/** The groups as the service has them. Only what everybody has from the first day is no news: it stands behind what the player can get. */
function inTurn({ groups, rows: list }) {
  const last = groups.findLastIndex((g) => g.key === 'fits' || g.key === 'open'); if (groups[0]?.key !== 'have' || last < 1 || list.some((r) => r.group === 'have' && !r.isDefault)) return groups;
  return [...groups.slice(1, last + 1), groups[0], ...groups.slice(last + 1)];
}

/** What a shop beats, or the own ship, is no advice: it stands behind what can be had, in a group of its own. In the order of what is saved a price that is missing saves nothing, so those come last. */
function ordered(groups, list, sort) {
  const rows = list.map((r) => (['fits', 'open'].includes(r.group) && ['better', 'fitted'].includes(r.answer) ? { ...r, group: 'beaten' } : r)); if (sort === 'worth') { const turn = (r) => (r.worth > 0 ? 0 : r.worth == null && r.upTo > 0 ? 1 : 2); rows.sort((x, y) => turn(x) - turn(y) || (turn(x) === 1 ? x.name.localeCompare(y.name) : 0)); }
  const last = groups.findLastIndex((g) => g.key === 'fits' || g.key === 'open'); const all = [...groups.slice(0, last + 1), { key: 'beaten', label: 'A better one is in the shop' }, ...groups.slice(last + 1)];
  return { rows, groups: all.map((g) => ({ ...g, count: rows.filter((r) => r.group === g.key).length })).filter((g) => g.count) };
}
/** The row whose answer stands beside the list from the start: the first one the player can have and use. Whoever looked for something sees what was found. Null where there is none. */
function opening({ groups, rows: list }, { ship, own }) {
  const all = groups.flatMap((g) => list.filter((r) => r.group === g.key)); const useful = (r) => ['fits', 'open', 'have'].includes(r.group) && r.fits !== false && (ship || !SLOT_OF[r.what]);
  return all.find(useful) ?? (own ? all[0] : null) ?? null;
}

/** Whoever ticks one goes on with the next one: what was ticked stays where it stood, also when this list has it no more or in another group, until another list is chosen. */
function standing({ groups, rows: list }, held) {
  const by = (g) => list.filter((r) => r.group === g.key && !held?.rows.some((x) => x.uuid === r.uuid)); if (!held) return groups.map((g) => ({ ...g, rows: by(g) }));
  return [...held.groups, ...groups.filter((g) => !held.groups.some((x) => x.key === g.key))].map((g) => {
    const now = by(g); for (const x of held.rows.filter((r) => r.group === g.key).sort((a, b) => a.nth - b.nth)) now.splice(x.nth, 0, { ...x, ...list.find((r) => r.uuid === x.uuid) });
    return { ...g, count: now.length, rows: now };
  }).filter((g) => g.count);
}

function all(view, d) {
  const { m, marked, seen, sort } = d; const low = view.form === 'narrow'; const { params } = view; const held = kept(`ticked in ${FILTERS.map((f) => params[f] ?? '').join('|')}`, null); const groups = standing(d, held.value);
  const tick = (r, on) => {
    const place = (x) => x.uuid === r.uuid; const g = groups.find((x) => x.rows.some(place));
    if (g) held.value = { groups: groups.map(({ key, label }) => ({ key, label })), rows: [...(held.value?.rows ?? []).filter((x) => !place(x)), { ...r, owned: on, group: g.key, nth: g.rows.findIndex(place) }] };
    if (!params.at && marked) view.stay({ at: marked.uuid });
    return have(view, r, on);
  };
  const top = Math.max(...d.rows.map((r) => r.worth ?? 0), 1); const tall = view.form === 'tall' ? MORE : 0; const most = (view.guided ? FIRST - 1 : FIRST) + tall; const enough = ENOUGH + (tall ? 1 : 0); // Guide me is for those who shall read less
  const set = (more) => { held.forget(); return view.set({ at: null, ...more }); }; const none = !d.rows.length && !marked && nothing(view, d);
  const known = view.missing('patch') ? ([id]) => !['open', 'new'].includes(id) : () => true; const said = m && answerOf(m, { brief: true, money: view.me.money }); const own = [params.q, params.type, params.material].some(Boolean); let stands = 0;
  const cards = [() => card({ size: 'fill', key: 'list', parts: [
    tabs({ about: 'Which blueprints', rows: Object.entries(VIEWS).filter(known).map(([id, words]) => ({ id, words, count: d.views[id].count })), open: REST[seen] ? 'all' : seen, onpick: (id) => set({ show: id }) }),
    buttons([REST[seen] && pick({ about: 'Which of all', look: 'menu', value: seen, rows: Object.entries(REST).filter(known).map(([value, words]) => ({ value, words: value === 'new' ? `${words} ${d.patch}` : words, count: d.views[value].count })), onpick: (v) => set({ show: v }) }),
      pick({ about: 'Which kind', look: 'menu', value: params.type ?? null, rows: [{ value: null, words: 'Any kind' }, ...d.types.map((x) => ({ value: x.name, words: x.name, count: x.count }))], onpick: (type) => set({ type }) }),
      pick({ about: 'Which material', look: 'menu', value: params.material ?? null, rows: [{ value: null, words: 'Any material' }, ...d.materials.map((x) => ({ value: x.key, words: x.name, count: x.count }))], onpick: (material) => set({ material }) }),
      pick({ about: 'Order', look: 'menu', value: sort, rows: Object.entries(ORDER).map(([value, words]) => ({ value, words })), onpick: (v) => set({ sort: v }) }),
      params.q && pick({ about: 'The word looked for', look: 'set', rows: [{ value: 'q', words: `"${params.q}"` }], onpick: () => set({ q: null }) })].filter(Boolean)),
    ...groups.map((g) => {
      const shut = stands && (stands >= enough || (FAR.includes(g.key) && !tall)); const first = shut ? most : Math.max(2, most - stands); if (!shut) stands += Math.min(g.count, first);
      const list = () => rows({ key: g.key, about: g.label, open: low ? null : marked?.uuid, first, rows: g.rows.map((r) => row(view, { seen, sort, marked, top, tick }, r, low)) });
      return shut ? fold({ words: g.label, count: g.count, look: 'head', key: `group ${g.key}` }, list) : seen === 'owned' || seen === 'default' ? list() : block({ title: g.label, count: g.count, key: `group ${g.key}`, parts: list() });
    }),
    d.hidden > 0 && note({ sign: 'info', key: 'hidden', words: `${plural(d.hidden, 'more from an illegal job is', 'more from illegal jobs are')} hidden.`, buttons: [{ words: 'Show them', go: () => view.call('setSettings', { legalOnly: false }) }] }),
    seen === 'owned' && note({ sign: 'blueprint', words: 'Got another one?', line: 'Tick it in the list when the game says Received Blueprint.', buttons: [{ words: 'See what you can get', go: show({ show: 'open' }) }] }),
  ] })];
  if (none) return { scene: 'workshop', [low ? 'head' : 'left']: [() => empty({ at: low ? 'page' : 'column', ...none })], cards };
  const head = (at) => () => answer({ at, words: heading(d, params, own), lines: [under(view, d, own)] });
  if (low) return { scene: 'workshop', head: [head('page')], cards };
  if (!marked) return { scene: 'workshop', sticky: true, left: overall(view, d), right: [head('scene')], cards };
  return {
    scene: 'workshop', sticky: true,
    left: [
      () => answer({ at: 'column', over: about(m), ...said }),
      () => said.main && main(said.main),
      () => buttons([{ words: `Open the ${m.name}`, go: show({ id: m.uuid }) }]),
      () => (marked.isDefault ? null : toggle({ look: 'tick', words: 'I have it', on: marked.owned, onturn: (on) => tick(groups.flatMap((g) => g.rows).find((r) => r.uuid === marked.uuid) ?? marked, on) })),
      () => onlyHere(view, m.guided),
    ],
    right: [head('scene')], cards,
  };
}
/** Beside a list in which nothing can be had and used today: what that comes from, and the next press. */
function overall(view, { seen, ship, ranks, rows: list, groups }) {
  const beaten = list.find((r) => r.group === 'beaten' && r.fits); const rank = main({ words: 'Tell my ranks', sign: 'rank', go: ['progress', { tab: 'you', read: true }] });
  if (!ship && list.some((r) => SLOT_OF[r.what])) return [() => answer({ at: 'column', words: 'Tell the helper your ship first', lines: ['Then it picks out what fits.'] }), () => view.need({ ship: 'to pick out what fits' })];
  if (!ranks || groups.every((g) => g.key === 'ask')) return [() => answer({ at: 'column', words: 'Tell the helper your ranks first', lines: ['Then it knows which jobs you can take, and which blueprints they give.'] }), () => rank];
  return [
    () => answer({ at: 'column', words: seen === 'worth' ? `Nothing here pays for your ${ship.name}` : `Nothing here for your ${ship.name} today`, lines: [beaten && `The ${beaten.name} fits, but a shop has a better one.`, 'Pick a row to see its answer.'] }),
    () => (seen === 'nosale' ? rank : main({ words: 'See what no shop sells', sign: 'blueprint', go: show({ show: 'nosale' }) })),
  ];
}
/** The tick for good, with the way back. */
async function have(view, { uuid, name }, on) {
  await view.call('setOwned', uuid, on);
  view.toast(on ? `The ${name} is on your list.` : `The ${name} is off your list.`, { undo: () => view.call('setOwned', uuid, !on) });
}
const WHICH = { worth: 'cheaper to make', open: 'you can get', nosale: 'that no shop sells', jobs: 'from a known job', default: 'that everyone has', missing: 'you still need' };
const heading = ({ total, seen, patch, materials }, { material }, own) => (seen === 'owned' ? `You have ${plural(total, 'blueprint')}` : seen !== 'all' ? `${num(total)} ${seen === 'new' ? `new in ${patch}` : WHICH[seen]}` : material ? `${num(total)} use ${materials.find((x) => x.key === material)?.name ?? material}` : `${own ? '' : 'All '}${plural(total, 'blueprint')}`);
function under(view, { open, seen, bench, ownedCount, views, ranks, groups }, own) {
  if (seen === 'worth') return bench?.have === false && bench.offer ? h('span', `Not counted: a fabricator, ${num(bench.offer.price)} once, `, age(bench.offer)) : 'Held against a shop part that is as good';
  if (seen === 'open') return ranks ? 'From jobs open to you now' : h('span', 'Tell the helper your ranks, and this list grows. ', link({ words: 'Tell my ranks', go: ['progress', { tab: 'you', read: true }] }));
  const ask = groups.find((g) => g.key === 'ask')?.count;
  if (seen === 'owned') return ownedCount === views.default.count ? 'Everyone starts with these' : `${num(views.default.count)} of them from the start`;
  return seen === 'default' ? 'They are there from the first day' : seen === 'all' && !own ? null : !open && ask ? `${num(ask)} may be open to you` : `${num(open)} you can get`;
}
/** Why the list is empty, and what helps. */
function nothing(view, { seen }) {
  const { q, type, material } = view.params;
  if (q || type || material) return { words: 'No blueprint fits', line: 'Take a filter away or check the spelling.', main: main({ words: 'Clear all filters', sign: 'close', go: () => view.set({ at: null, q: null, type: null, material: null, show: 'all' }) }) };
  if (seen === 'worth') return { words: 'Right now shops ask less for everything', main: main({ words: 'See what no shop sells', sign: 'blueprint', go: show({ show: 'nosale' }) }) };
  if (seen === 'open') return { words: 'No job you can take gives a blueprint you still need', line: 'Tell the helper your ranks, and this list grows.', main: main({ words: 'Tell my ranks', sign: 'rank', go: ['progress', { tab: 'you', read: true }] }) };
  return { words: 'No blueprint fits', main: main({ words: 'See all of them', sign: 'blueprint', go: show({ show: 'all' }) }) };
}
/** One blueprint in the list: what it makes, how one comes by it, and the number one holds against the others. */
function row(view, { seen, sort, marked, top, tick }, r, low) {
  return {
    id: r.uuid, name: r.name, picture: thingOf({ what: r.what, name: r.name }), marks: [r.isNew && tag('new', { tone: 'new' }), r.illegal && tag('Illegal', { tone: 'bad' })].filter(Boolean), line: [sized(r), seen !== 'owned' && seen !== 'default' && reach(r), !low && sort === 'worth' && r.worth > 0 && `${num(r.make)} to make, ${num(r.shop.price)} to buy`].filter(Boolean), ...brings(r, sort), bar: sort === 'worth' && r.worth > 0 && r.group !== 'beaten' ? r.worth / top : null,
    tick: { on: r.owned, words: `I have the ${r.name}`, onturn: (on) => (r.isDefault ? view.toast(`Everyone starts with the ${r.name}. It stays on your list.`) : tick(r, on)) }, go: low || r.uuid === marked?.uuid ? show({ id: r.uuid }) : () => view.set({ at: r.uuid }),
  };
}
const reach = (r) => (r.isDefault ? 'everyone has it' : r.owned ? 'you have it' : r.of ? `job gives ${r.always ? 'only this one' : `1 of ${num(r.of)}`}` : null);
const quiet = (words) => h('span.quiet', words);
/** What one looks for in this order: what making saves, how long it takes, how many jobs give it. Where a shop asks less, no number stands out. */
function brings(r, sort) {
  if (sort === 'time') return { number: r.time?.replace(' minutes', ' min').replace(' minute', ' min').replace(' seconds', ' s') ?? UNKNOWN.time };
  if (sort === 'jobs') return r.missionCount ? { number: num(r.missionCount), unit: r.missionCount === 1 ? 'job' : 'jobs' } : { age: quiet('no job known') };
  const at = r.shop || r.old ? oldest([r.old, r.shop]) : null; const old = at && age(at, { look: 'dot', how: 'row' });
  if (r.group === 'beaten') return { age: quiet(r.answer === 'fitted' ? 'yours is as good' : 'a better one in the shop') };
  if (r.worth > 0) return { number: num(r.worth), unit: 'saved', age: old };
  if (r.upTo > 0) return { age: quiet(r.missing?.length ? `dig ${and(r.missing.map((i) => `${num(i.count ?? i.scu)}${i.count == null ? ' SCU' : ''} ${i.name}`))}` : 'one material has no price') };
  if (r.worth != null || r.upTo != null) return { age: quiet(r.instead ? 'another part costs less' : 'a shop asks less') };
  return { age: quiet(r.sold ? 'price not known' : 'not in shops') };
}
/** For the one search field: the list that stands open, by name or by kind. */
export function find(text, view, d) {
  if (!d.rows) return null;
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return d.rows.filter((r) => words.every((w) => `${r.name} ${r.what} ${r.type}`.toLowerCase().includes(w))).map((r) => ({ name: r.name, sign: 'blueprint', line: [sized(r), reach(r)].filter(Boolean).join(', '), address: show({ id: r.uuid }) }));
}
