// Gear: what to take along. The running job picks one of the twelve packing lists; the answer counts what is not ticked yet, all of it from one place.
import { a, age, ages, and, answer, block, button, buttons, buyWay, card, empty, h, howOld, info, kept, late, link, main, num, oldest, OPEN_JOB, plural, rows, sceneFor, several, short, start, way, where } from '../parts/index.mjs';
import { at, behind, choose, dated, door, drawn, free, inYour, known, leads, oneOf, onlyHere, sources } from './shared-gear.mjs';

export const title = 'What should I take along?';
export const lists = ['gear'];

export async function load(view) {
  const more = free(view); const trip = oneOf(view.params.trip, TRIPS); const { trips = null } = view.params;
  const [list, guns, suit, tools] = await Promise.all([view.call('packing', trip, more), view.call('gear', { tab: 'weapons' }), view.call('suit', 'light', more), view.call('tools', more)]);
  const all = trips ? await Promise.all((await view.call('coachKits')).map((k) => view.call('packing', k.id, more))) : null;
  const tool = tools.rows.find((t) => t.cost && t.top);
  return { list, all, guns: guns.shops, suit: suit?.cost ? { cost: suit.cost, updatedAt: suit.oldest } : null, tool: tool ? { cost: tool.cost, updatedAt: tool.top.oldest } : null };
}

/** "2 MedPens (Hemozal)": what stands in brackets keeps its place behind the word. */
const counted = (n, name) => { const [, word, more = ''] = /^(.*?)( \([^)]*\))?$/.exec(name); return n > 1 ? `${num(n)} ${several(word)}${more}` : name; };
/** Why this list and no other: "For your hauling job", else what the list is called. */
const label = (l) => (l.job ? `For your ${l.name.split(' ')[0].toLowerCase()} job` : l.id === 'kit-first-hours' ? 'Your first hours on foot' : l.name);
/** The twelve trips: which drawing stands for one in the list, and what stands behind its packing list. */
const TRIPS = { 'kit-first-hours': ['helmet', 'city-night'], 'kit-hauling': ['crate', 'freight'], 'kit-bunkers': ['rifle', 'bunker'], 'kit-hand-mining': ['gems', 'cave'], 'kit-vehicle-mining': ['roc', 'outpost'], 'kit-ship-mining': ['miner', 'mine'], 'kit-salvage': ['scraper', 'wreck'], 'kit-bounties': ['badge', 'fight'], 'kit-rescue': ['pen', 'lights'], 'kit-cold-and-hot': ['suit', 'city-snow'], 'kit-contested-zones': ['keycard', 'doors'], 'kit-worm': ['creature', 'worm'] };
const of = (things, is) => things.filter((x) => x.is === is);
const these = (n) => (n === 1 ? 'this 1 thing' : `these ${num(n)} things`);

/** Every tick of the packing list as it stands there now, and the one of this thing. */
const ticks = () => [...document.querySelectorAll('main .row [role="checkbox"]')]; const tickOf = (id) => ticks().find((x) => x.dataset.key.endsWith(` tick ${id}`));
/** What comes after a thing that is ticked: the next one without a tick, from the end on again from the top. Null after the last one. */
function after(id) { const all = ticks(); const i = all.indexOf(tickOf(id)); return [...all.slice(i + 1), ...all.slice(0, Math.max(i, 0))].find((x) => x.getAttribute('aria-checked') === 'false')?.dataset.key.split(' tick ')[1] ?? null; }

export function draw(view, { list, all, guns, suit, tool }) {
  // A ticked row moves down to what one has, so the keyboard goes on at the next thing: five things, five presses. The new list may have that one in another group, so it is looked for once more when it stands there
  const turned = kept('ticked', null); const goTo = (id, keys) => tickOf(id)?.focus({ preventScroll: !keys, focusVisible: keys });
  const turn = (id) => async (on) => {
    const now = { id, on, to: (on && after(id)) || id, keys: !!document.activeElement?.matches(':focus-visible') }; turned.value = now; if (now.to !== id) goTo(now.to, now.keys);
    try { await view.call('setHave', id, on); } catch (err) { turned.value = null; goTo(id, now.keys); throw err; }
  };
  if (turned.value && list.things.some((x) => x.entryId === turned.value.id && x.ticked === turned.value.on)) {
    const { to, keys } = turned.value; turned.value = null;
    queueMicrotask(() => { const at = document.activeElement; if (!at || at === document.body || at.matches('h1, .row [role="checkbox"]')) goTo(to, keys); }); // whoever went on somewhere else stays there
  }
  const { top } = list; const open = list.things.filter((x) => !x.ticked); const have = list.things.filter((x) => x.ticked); const inIt = of(open, 'here'); const missing = of(open, 'rest').filter((x) => x.id); const sure = open.some((x) => x.id); // while the list of all things is not in, nobody can say what no shop has
  const counters = top?.shops ?? []; const first = top && { ...top, shop: counters[0].shop }; const same = new Set(inIt.map((x) => howOld(x.updatedAt, 'row'))).size < 2; // then the one age under the answer is enough
  const back = () => view.set({ trips: null }); const another = { sign: 'swap', words: 'Another trip', go: all ? back : () => view.set({ trips: 'open' }) };

  // The other places for the whole list, and what does the same as one thing of it: small windows at what was pressed
  const elsewhere = (e) => choose(e.currentTarget, { title: 'Other places for this list', rows: list.others.map((o) => ({ id: o.place, name: short(o), line: [way(o, 'row'), o.n < list.of && `${num(o.n)} of ${num(list.of)} things`].filter(Boolean), number: num(o.cost), age: o.oldest, go: leads(o).go })) });
  const swap = (x, id, name) => async () => { await view.call('setSwap', x.entryId, id === x.entryId ? null : id); view.toast(`${name} is on the list.`, { undo: () => view.call('setSwap', x.entryId, x.of ? x.id : null) }); };
  const instead = (x) => (e) => choose(e.currentTarget, { title: `Instead of the ${x.plain}`, rows: x.instead.map((o) => ({ id: o.id, name: o.name, picture: drawn(o), line: o.offer ? buyWay(o.offer) : 'not sold', number: o.offer && num(o.offer.price), age: o.offer?.updatedAt, go: swap(x, o.id, o.name) })) });
  const row = (x) => ({ id: x.entryId, go: x.id ? ['gear', { id: x.id }] : null, picture: drawn(x), name: [counted(x.count, x.plain), x.color && `, in ${x.color}`].filter(Boolean).join(''), line: [x.why, !x.must && 'nice to have'].filter(Boolean).join(', '), number: x.price != null ? num(x.price * x.count) : null, age: same ? null : x.updatedAt,
    tick: { on: x.ticked, words: `I have it: ${x.plain}`, onturn: turn(x.entryId) }, button: x.instead.length > 0 && !x.ticked ? button({ kind: 'sign', sign: 'swap', ear: `Take something else instead of the ${x.plain}`, key: `swap ${x.entryId}`, go: instead(x) }) : null });
  const beside = (x, words) => ({ ...row(x), line: [words, x.offer && buyWay(x.offer)].filter(Boolean).join(', '), number: x.offer ? num(x.offer.price * x.count) : null, age: x.offer?.updatedAt });
  const mine = (x) => ({ ...row(x), number: null, age: null, tone: 'quiet', line: x.start ? 'Yours from the start, look in your room' : x.stash.length ? start(inYour(short(x.stash[0]))) : 'You have it' });
  const car = (c) => ({ id: c.id, go: ['ships', { id: c.id }], picture: 'roc', name: c.name, line: [c.rent ? `to rent for a day, ${buyWay(c.rent)}` : c.buy && `to buy, ${buyWay(c.buy)}`, c.rent && c.buy && `${num(c.buy.price)} to buy it`].filter(Boolean), number: c.rent ? num(c.rent.price) : c.buy ? num(c.buy.price) : null });
  const packed = [
    ...counters.map(({ shop }, i) => rows({ look: 'tall', key: `pack ${i}`, about: 'What to pack', heads: counters.length > 1 ? { name: `At ${door({ ...top, shop })}` } : null, rows: inIt.filter((x) => x.shop === shop).map(row) })),
    rows({ look: 'tall', key: 'not there', about: 'What this place does not have', heads: sure ? { name: 'Not there' } : null, rows: of(open, 'rest').map((x) => (x.id ? beside(x, x.offer ? null : 'not sold') : row(x))) }),
    rows({ look: 'tall', key: 'apart', about: 'What the sum leaves out', heads: { name: 'Not counted' }, rows: of(open, 'apart').map((x) => beside(x, 'nice to have')) }),
    rows({ look: 'tall', key: 'cars', about: 'What to drive', heads: { name: 'To drive' }, rows: list.cars.map(car) }),
    rows({ look: 'tall', key: 'mine', about: 'What you have', rows: have.map(mine) }),
  ];

  const doors = [
    { id: 'weapons', go: ['gear', { tab: 'weapons' }], picture: 'rifle', name: 'Weapons', line: guns > 0 && `${num(guns)} kinds` },
    { id: 'armor', go: ['gear', { tab: 'armor' }], picture: 'helmet', name: 'Armor', line: suit && `suits from ${num(suit.cost)}` },
    { id: 'meds', go: ['gear', { tab: 'meds' }], picture: 'pen', name: 'Medicine', line: 'and food' },
    { id: 'tools', go: ['gear', { tab: 'tools' }], picture: 'tool', name: 'Tools', line: tool && `from ${num(tool.cost)}` },
    { id: 'parts', go: ['parts', { kind: 'Ship gun' }], picture: 'part', name: 'Ship guns', line: 'and parts' },
  ];
  // Twelve trips in the place of the list: what each costs, and where all of it is. A price that is old says so in its line: an age beside one number pushes all the others out of theirs
  const trip = (l) => ({ id: l.id, picture: TRIPS[l.id]?.[0] ?? 'crate', name: l.name, line: l.top ? [[l.top.here ? 'here' : where(l.top, { how: 'row' }), l.top.shops.length > 1 && `${num(l.top.shops.length)} shops`, l.rest.length > 0 && `${plural(l.rest.length, 'thing')} missing`, l.cars.length > 0 && `and ${a(l.cars[0].name)} to rent`].filter(Boolean).join(', '), late(l.top.oldest) && age(l.top.oldest, { look: 'dot', how: 'row' })].filter(Boolean) : of(l.things, 'ticked').length === l.things.length ? 'you have everything' : 'in no shop right now', number: l.top && num(l.top.cost), go: () => view.set({ trip: l.id, trips: null }) });
  const upTo = (ls) => { const ages = ls.flatMap((l) => (l.top && !late(l.top.oldest) ? [l.top.oldest] : [])); return ages.length ? `Prices up to ${howOld(oldest(ages))}` : null; }; // what is older says so in its row

  const wide = view.form === 'wide'; // there two cards stand side by side, and the list needs the whole width of its own
  const trips = () => rows({ look: 'tall', key: 'trips', about: 'Twelve trips', open: list.id, rows: all.map(trip) });
  const packing = () => (all ? card({ title: 'What are you up to?', key: 'trips', line: ['A press shows what to pack for it.', upTo(all)], ...(wide ? { parts: [trips()] } : { side: trips() }) })
    : card({ title: list.name, key: 'list', line: [list.for, h('span', list.tip, ' ', info({ about: 'this list', title: list.name, lines: [list.note, sources(list.sources)] }))], ...(wide ? { parts: [block({ title: 'Tick what you have', level: 3, parts: [packed] })] } : { sideTitle: 'Tick what you have', side: packed }) }));
  // The five doors: under the answer in the tall window, in a column of their own in the wide one, where a card would stand empty beside a long list, and below it in one column
  const doorsIn = view.form !== 'narrow'; const doorRows = () => rows({ look: 'tall', about: 'All gear', key: 'doors', rows: doors }); const aged = [suit, tool].filter(Boolean);
  return {
    scene: behind(view, TRIPS[list.id]?.[1] ?? sceneFor({ page: 'gear' })) /* the same with the trips open: the picture does not jump at a press */, low: true, whole: wide /* the doors stand in a column of their own: folding them away saves no height */, lists: all ? { open: 'trips', back: { words: 'Back to your list', go: back } } : null,
    left: [
      () => (!open.length ? answer({ at: 'column', by: label(list), words: 'You have everything for this trip', lines: ['Ticks stay until you change them.'] })
        : !top ? empty({ at: 'column', ...(sure ? { words: 'No shop has these things right now' } : { words: 'The shops are not in yet', line: 'They appear here by themselves. The list says what to pack.' }), main: main(another) })
          : answer({ at: 'column', by: label(list), words: `Pack ${these(top.n)} for`, number: num(top.cost), unit: 'aUEC', rest: counters.length === 1 ? `${top.n > 1 ? 'all ' : ''}${at(first, true)}` : `${and(counters.map((s) => `${num(s.n)} at ${door({ ...top, shop: s.shop })}`))}, ${top.here ? `${counters.length === 2 ? 'both ' : 'all '}` : ''}${where(top)}`, lines: [known(top.oldest, list.others.length > 0 && link({ sign: null, words: 'Other places', go: elsewhere })), missing.length > 0 && (missing.length === 1 ? `The ${missing[0].plain} is not sold there.` : `${num(missing.length)} more things are not sold there.`)] })),
      () => (open.length ? top && main(leads(first, top.got.map((g) => ({ id: g.id, count: g.count, shop: g.shop })), counters.length)) : main(list.job ? { ...OPEN_JOB, go: ['jobs', { tab: 'job', byGame: true }] } : another)),
      () => (open.length ? top : list.job) && buttons([{ ...another, key: 'another', pressed: !!all }]),
      () => onlyHere(view, list.guided),
      () => (open.length ? view.need({ place: 'Then you see how far it is.' }) : null),
    ],
    ...(wide && { right: [packing] }),
    third: doorsIn ? [() => block({ title: 'Or look for one thing', key: 'doors', parts: [doorRows(), dated(aged)] })] : null,
    cards: wide ? [] : doorsIn ? [packing] : [packing, () => card({ title: 'Or look for one thing', key: 'doors', line: aged.length > 0 && start(ages(aged)), side: doorRows() })],
  };
}
